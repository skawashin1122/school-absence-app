from sqlalchemy.orm import Session, joinedload # joinedload をインポート
from . import models, schemas
from datetime import date
from typing import Optional
from .security import get_password_hash # get_password_hashを追加

def get_teacher_by_email(db: Session, email: str) -> Optional[models.Teacher]:
    return db.query(models.Teacher).filter(models.Teacher.email == email).first()

def get_parent_by_email(db: Session, email: str) -> Optional[models.Parent]:
    return db.query(models.Parent).filter(models.Parent.email == email).first()

def create_report(db: Session, report: schemas.ReportCreate, parent_id: int):
    db_report = models.AbsenceRecord(**report.model_dump(), reported_by_parent_id=parent_id)
    db.add(db_report)
    db.commit()
    db.refresh(db_report)
    return db_report

def get_reports_by_parent(db: Session, parent_id: int, skip: int = 0, limit: int = 100):
    return db.query(models.AbsenceRecord).filter(models.AbsenceRecord.reported_by_parent_id == parent_id).offset(skip).limit(limit).all()

def get_reports(db: Session, class_id: Optional[int] = None, start_date: Optional[date] = None, end_date: Optional[date] = None, status: Optional[models.StatusEnum] = None, reason_category: Optional[models.ReasonCategoryEnum] = None): # <-- reason_category を引数に追加
    """
    複数の条件で欠席・遅刻連絡を検索する
    """
    # query = db.query(models.AbsenceRecord).join(models.Student)
    # ▼▼▼ クエリの構築部分を修正 ▼▼▼
    query = (
        db.query(models.AbsenceRecord)
        .join(models.Student)
        .options(
            joinedload(models.AbsenceRecord.student).joinedload(models.Student.class_),
            joinedload(models.AbsenceRecord.reporter)
        )
    )
    
    if class_id:
        query = query.filter(models.Student.class_id == class_id)
    if start_date:
        query = query.filter(models.AbsenceRecord.absence_date >= start_date)
    if end_date:
        query = query.filter(models.AbsenceRecord.absence_date <= end_date)
    if status:
        query = query.filter(models.AbsenceRecord.status == status)
    if reason_category: # ▼▼▼ この if ブロックを新たに追加 ▼▼▼
        query = query.filter(models.AbsenceRecord.reason_category == reason_category)
        
    return query.order_by(models.AbsenceRecord.reported_at.desc()).all()

def update_report_status(db: Session, report_id: int, status: schemas.StatusEnum, teacher_id: int):
    db_report = db.query(models.AbsenceRecord).filter(models.AbsenceRecord.id == report_id).first()
    if db_report:
        db_report.status = status
        db_report.approved_by_teacher_id = teacher_id
        db.commit()
        db.refresh(db_report)
    return db_report

# get_reports_for_export は get_reports に統合できるので削除してもよいが、一旦残しておく
def get_reports_for_export(db: Session, start_date: date, end_date: date):
    return db.query(models.AbsenceRecord).filter(
        models.AbsenceRecord.absence_date >= start_date,
        models.AbsenceRecord.absence_date <= end_date
    ).all()

# --- 教員CRUD ---
def get_teachers(db: Session):
    return db.query(models.Teacher).all()

def create_teacher(db: Session, user: schemas.UserCreate, is_admin: bool = False, school_id: int = 1):
    hashed_password = get_password_hash(user.password)
    db_teacher = models.Teacher(
        email=user.email, name=user.name, password_hash=hashed_password, 
        is_admin=is_admin, school_id=school_id # school_idは当面1で固定
    )
    db.add(db_teacher)
    db.commit()
    db.refresh(db_teacher)
    return db_teacher

# --- 保護者CRUD ---
def get_parents(db: Session):
    return db.query(models.Parent).all()

def create_parent(db: Session, user: schemas.UserCreate):
    hashed_password = get_password_hash(user.password)
    db_parent = models.Parent(email=user.email, name=user.name, password_hash=hashed_password)
    db.add(db_parent)
    db.commit()
    db.refresh(db_parent)
    return db_parent

# --- 生徒CRUD ---
def get_students(db: Session, class_id: Optional[int] = None):
    query = db.query(models.Student)
    if class_id:
        query = query.filter(models.Student.class_id == class_id)
    return query.all()

def create_student(db: Session, student: schemas.StudentCreate):
    db_student = models.Student(**student.model_dump())
    db.add(db_student)
    db.commit()
    db.refresh(db_student)
    return db_student

# --- クラスCRUD ---
def get_classes(db: Session, school_id: int = 1):
    # return db.query(models.Class).filter(models.Class.school_id == school_id).all()
    return db.query(models.Class).filter(models.Class.school_id == school_id).order_by(models.Class.id).all() # id順でソート

# --- ユーザーのパスワードを更新 ---
def update_teacher_password(db: Session, teacher: models.Teacher, new_password: str):
    teacher.password_hash = get_password_hash(new_password)
    db.add(teacher)
    db.commit()

def update_parent_password(db: Session, parent: models.Parent, new_password: str):
    parent.password_hash = get_password_hash(new_password)
    db.add(parent)
    db.commit()
