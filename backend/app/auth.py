from fastapi import APIRouter, Depends, HTTPException, status
from starlette.responses import JSONResponse # <-- この行を追加
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session
import logging
from typing import Optional

from . import crud, schemas, models
from .database import get_db
from .security import create_access_token, verify_password, verify_token, create_password_reset_token, verify_password_reset_token

from .email import send_reset_password_email # メール送信関数をインポート
from fastapi import BackgroundTasks # バックグラウンドタスクを利用

login_attempts = {}

router = APIRouter(prefix="/api/auth", tags=["Authentication"])
logger = logging.getLogger(__name__)

def authenticate_user(db: Session, username: str, password: str) -> Optional[tuple[str, models.Teacher | models.Parent]]:
    """ユーザーを認証し、ロールとユーザーオブジェクトを返す"""
    
    # --- ▼▼▼ ここからデバッグログを追加 ▼▼▼ ---
    logger.info("="*30)
    logger.info("authenticate_user 関数が呼び出されました。")
    logger.info(f"フロントエンドから受け取った username: '{username}'")
    logger.info(f"フロントエンドから受け取った password: '{password}'")
    
    # ログイン試行回数チェック
    if login_attempts.get(username, 0) >= 5:
        logger.warning(f"ユーザー'{username}'のログイン試行回数が上限を超えました。")
        raise HTTPException(status_code=429, detail="Too Many Requests")

    # まず教員テーブルを検索
    teacher = crud.get_teacher_by_email(db, email=username)
    logger.info(f"DBから教員を検索した結果: {teacher}")

    if teacher:
        logger.info(f"DBに保存されているハッシュ値: '{teacher.password_hash}'")
        is_password_correct = verify_password(password, teacher.password_hash)
        logger.info(f"パスワードの検証結果 (verify_password): {is_password_correct}")
        
        if is_password_correct:
            logger.info("教員として認証成功！")
            login_attempts[username] = 0
            return "teacher", teacher

    # 次に保護者テーブルを検索
    parent = crud.get_parent_by_email(db, email=username)
    logger.info(f"DBから保護者を検索した結果: {parent}")
    
    if parent:
        logger.info(f"DBに保存されているハッシュ値: '{parent.password_hash}'")
        is_password_correct = verify_password(password, parent.password_hash)
        logger.info(f"パスワードの検証結果 (verify_password): {is_password_correct}")
        
        if is_password_correct:
            logger.info("保護者として認証成功！")
            login_attempts[username] = 0
            return "parent", parent

    # 失敗したら試行回数をインクリメント
    login_attempts[username] = login_attempts.get(username, 0) + 1
    logger.warning(f"ユーザー'{username}'の認証に失敗しました。")
    logger.info("="*30)
    return None

@router.post("/token", response_model=schemas.Token)
async def login_for_access_token(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    auth_result = authenticate_user(db, username=form_data.username, password=form_data.password)
    if not auth_result:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    role, user = auth_result
    access_token = create_access_token(data={"sub": user.email, "role": role})
    user_info = schemas.UserInDB.from_orm(user)  # ユーザー情報をレスポンスに追加   
    return {"access_token": access_token, "token_type": "bearer", "user_info": user_info}

async def get_current_user(token_data: schemas.TokenData = Depends(verify_token), db: Session = Depends(get_db)):
    user = (
        crud.get_teacher_by_email(db, email=token_data.email) if token_data.role == "teacher"
        else crud.get_parent_by_email(db, email=token_data.email)
    )
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")
    return user

async def require_parent(current_user: models.Parent = Depends(get_current_user), token_data: schemas.TokenData = Depends(verify_token)):
    if token_data.role != "parent":
        raise HTTPException(status_code=403, detail="Operation not permitted for this role")
    return current_user

async def require_teacher(current_user: models.Teacher = Depends(get_current_user), token_data: schemas.TokenData = Depends(verify_token)):
    if token_data.role != "teacher":
        raise HTTPException(status_code=403, detail="Operation not permitted for this role")
    return current_user

async def require_admin(current_teacher: models.Teacher = Depends(require_teacher)):
    if not current_teacher.is_admin:
        raise HTTPException(status_code=403, detail="Administrator privileges required")
    return current_teacher

# @router.post("/password-recovery")
# def recover_password(body: schemas.PasswordResetRequest, db: Session = Depends(get_db)):
#     """パスワードリセットを申請し、リセットトークンを生成する"""
#     email = body.email
#     teacher = crud.get_teacher_by_email(db, email=email)
#     parent = crud.get_parent_by_email(db, email=email)

#     if not teacher and not parent:
#         # print(f"存在しないユーザー'{email}'のパスワードリセットが試行されました。") # このログは不要かも
#         return JSONResponse(status_code=200, content={"message": "If that email address is in our database, we will send you an email to reset your password."})

#     role = "teacher" if teacher else "parent"
#     reset_token = create_password_reset_token(email=email, role=role)
    
#     # --- ▼▼▼ logger.info を print に変更 ▼▼▼ ---
#     reset_link = f"https://localhost/reset-password.html?token={reset_token}"
#     print("="*50, flush=True)
#     print(f"パスワードリセットが申請されました: {email} ({role})", flush=True)
#     print("以下のリンクをユーザーに送信してください（メール送信の代わり）:", flush=True)
#     print(f"{reset_link}", flush=True)
#     print("="*50, flush=True)
#     # --- ▲▲▲ ここまで ▲▲▲ ---

#     return JSONResponse(status_code=200, content={"message": "If that email address is in our database, we will send you an email to reset your password."})

# recover_password 関数をこれで置き換える
@router.post("/password-recovery")
async def recover_password(
    body: schemas.PasswordResetRequest, 
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db)
):
    """パスワードリセットを申請し、リセットトークンを生成する"""
    email = body.email
    teacher = crud.get_teacher_by_email(db, email=email)
    parent = crud.get_parent_by_email(db, email=email)

    # ▼▼▼ ここのインデントを修正 ▼▼▼
    if not teacher and not parent:
        logger.info(f"存在しないユーザー'{email}'のパスワードリセットが試行されました。")
        # return文をインデントする
        return JSONResponse(status_code=200, content={"message": "If that email address is in our database, we will send you an email to reset your password."})

    role = "teacher" if teacher else "parent"
    reset_token = create_password_reset_token(email=email, role=role)
    reset_link = f"https://localhost/reset-password.html?token={reset_token}"

    background_tasks.add_task(send_reset_password_email, recipient_email=email, reset_link=reset_link)
    logger.info(f"パスワードリセットメールの送信タスクを追加しました: {email}")

    return JSONResponse(status_code=200, content={"message": "If that email address is in our database, we will send you an email to reset your password."})

@router.post("/reset-password")
def reset_password(body: schemas.PasswordResetConfirm, db: Session = Depends(get_db)):
    """リセットトークンを使って新しいパスワードを設定する"""
    token_data = verify_password_reset_token(body.reset_token)
    if not token_data or not token_data.email or not token_data.role:
        raise HTTPException(status_code=400, detail="無効なトークンです。")

    if token_data.role == "teacher":
        user = crud.get_teacher_by_email(db, email=token_data.email)
        if not user: raise HTTPException(status_code=404, detail="User not found")
        crud.update_teacher_password(db, user, body.new_password)
    elif token_data.role == "parent":
        user = crud.get_parent_by_email(db, email=token_data.email)
        if not user: raise HTTPException(status_code=404, detail="User not found")
        crud.update_parent_password(db, user, body.new_password)
    else:
        raise HTTPException(status_code=400, detail="Invalid role in token")

    # ▼▼▼ 応答を修正 ▼▼▼
    return JSONResponse(status_code=200, content={
        "message": "パスワードが正常にリセットされました。",
        "role": token_data.role
    })