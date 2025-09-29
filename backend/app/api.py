from fastapi import APIRouter, Depends, HTTPException # <-- HTTPException を追加
from starlette.responses import JSONResponse # <-- この行を追加
from sqlalchemy.orm import Session
from typing import List
from .security import verify_password
from starlette.responses import JSONResponse

from . import crud, schemas, models # <-- models をここに追加
from .database import get_db
from .auth import require_teacher, get_current_user # ログインユーザーを取得する関数をインポート
from .security import verify_password # <-- verify_password も必要

router = APIRouter(
    prefix="/api",
    tags=["General"],
)

# --- ログインユーザー情報 ---
@router.get("/users/me", response_model=schemas.UserInDB)
async def read_users_me(current_user = Depends(get_current_user)):
    """
    現在ログインしているユーザーの情報を取得する
    """
    return current_user

# --- 一般情報取得 ---
@router.get("/classes", response_model=List[schemas.Class])
def get_all_classes_for_general(db: Session = Depends(get_db), current_user = Depends(require_teacher)):
    """
    【要認証: 教員】
    学校に存在する全てのクラスのリストを取得する
    """
    return crud.get_classes(db)

# --- パスワード変更 ---
@router.post("/users/me/change-password")
def change_current_user_password(
    password_data: schemas.PasswordUpdate,
    current_user = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """【要認証】ログインユーザーが自身のパスワードを変更する"""
    if not verify_password(password_data.current_password, current_user.password_hash):
        raise HTTPException(status_code=400, detail="現在のパスワードが正しくありません。")
    
    # ここで models が使われている
    if isinstance(current_user, models.Teacher):
        crud.update_teacher_password(db, current_user, password_data.new_password)
    elif isinstance(current_user, models.Parent):
        crud.update_parent_password(db, current_user, password_data.new_password)
    
    return JSONResponse(status_code=200, content={"message": "パスワードが正常に変更されました。"})