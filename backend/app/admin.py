from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List
from . import crud, schemas
from .database import get_db
from .auth import require_admin # require_admin をインポート

router = APIRouter(
    prefix="/api/admin",
    tags=["Admin"],
    dependencies=[Depends(require_admin)] # このルーターのAPIはすべて管理者権限が必要
)

# --- ユーザー管理 ---
@router.get("/users", response_model=schemas.UserList)
def get_all_users(db: Session = Depends(get_db)):
    """全ユーザー（教員・保護者）のリストを取得"""
    teachers = crud.get_teachers(db)
    parents = crud.get_parents(db)
    return {"teachers": teachers, "parents": parents}

@router.post("/users/teacher", response_model=schemas.Teacher, status_code=201)
def register_new_teacher(user: schemas.UserCreate, db: Session = Depends(get_db)):
    """新しい教員アカウントを作成"""
    db_user = crud.get_teacher_by_email(db, email=user.email)
    if db_user:
        raise HTTPException(status_code=400, detail="Email already registered")
    return crud.create_teacher(db=db, user=user)

@router.post("/users/parent", response_model=schemas.Parent, status_code=201)
def register_new_parent(user: schemas.UserCreate, db: Session = Depends(get_db)):
    """新しい保護者アカウントを作成"""
    db_user = crud.get_parent_by_email(db, email=user.email)
    if db_user:
        raise HTTPException(status_code=400, detail="Email already registered")
    return crud.create_parent(db=db, user=user)

# --- 生徒管理 ---
@router.get("/students", response_model=List[schemas.Student])
def get_all_students(db: Session = Depends(get_db)):
    """全生徒のリストを取得"""
    return crud.get_students(db)

@router.post("/students", response_model=schemas.Student, status_code=201)
def register_new_student(student: schemas.StudentCreate, db: Session = Depends(get_db)):
    """新しい生徒を登録"""
    return crud.create_student(db=db, student=student)

# --- クラス管理 ---
@router.get("/classes", response_model=List[schemas.Class])
def get_all_classes(db: Session = Depends(get_db)):
    """全クラスのリストを取得"""
    return crud.get_classes(db)