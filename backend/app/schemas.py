from pydantic import BaseModel, EmailStr, ConfigDict
from datetime import date, datetime
from typing import List, Optional, Literal
from .models import AbsenceTypeEnum, ReasonCategoryEnum, StatusEnum

class ReportBase(BaseModel):
    absence_type: AbsenceTypeEnum
    absence_date: date
    reason_category: ReasonCategoryEnum
    reason_detail: Optional[str] = None

class ReportCreate(ReportBase):
    student_id: int

class ReportUpdateStatus(BaseModel):
    status: StatusEnum

# --- クラス情報のスキーマを新しく定義 ---
class ClassSimple(BaseModel):
    grade: int
    class_name: str
    model_config = ConfigDict(from_attributes=True)

# --- 保護者名のスキーマを新しく定義 ---
class ParentSimple(BaseModel):
    name: str
    model_config = ConfigDict(from_attributes=True)

class StudentSimple(BaseModel):
    id: int
    name: str
    student_number: Optional[str]
    class_: Optional[ClassSimple] = None # class_ フィールドを追加
    model_config = ConfigDict(from_attributes=True)

class Report(ReportBase):
    id: int
    reported_by_parent_id: int
    status: StatusEnum
    reported_at: datetime
    student: StudentSimple
    reporter: ParentSimple # reporter フィールドを追加
    model_config = ConfigDict(from_attributes=True)

class UserCreate(BaseModel):
    email: EmailStr
    name: str
    password: str

class User(BaseModel):
    id: int
    email: EmailStr
    name: str
    model_config = ConfigDict(from_attributes=True)

class UserInDB(BaseModel):
    id: int
    name: str
    email: EmailStr
    is_admin: Optional[bool] = None # is_adminフィールドを追加 (保護者の場合はNone)
    children: Optional[List[StudentSimple]] = [] # 子供のリストを追加 (保護者以外は空)
    model_config = ConfigDict(from_attributes=True)

class Token(BaseModel):
    access_token: str
    token_type: str
    user_info: UserInDB # ユーザー情報を追加

class TokenData(BaseModel):
    email: Optional[EmailStr] = None
    role: Optional[Literal['parent', 'teacher']] = None

class OAuth2PasswordRequestForm(BaseModel):
    username: str
    password: str

# --- クラス管理用スキーマ ---
class ClassBase(BaseModel):
    grade: int
    class_name: str
    academic_year: int

class ClassCreate(ClassBase):
    school_id: int

class Class(ClassBase):
    id: int
    school_id: int
    model_config = ConfigDict(from_attributes=True)

# --- 生徒管理用スキーマ ---
class StudentBase(BaseModel):
    name: str
    student_number: Optional[str] = None
    class_id: Optional[int] = None

class StudentCreate(StudentBase):
    pass

class StudentUpdate(StudentBase):
    pass
    
class Student(StudentBase):
    id: int
    model_config = ConfigDict(from_attributes=True)
    
# --- 教員・保護者管理用スキーマ ---
# UserCreateは既存のものを使う
class Teacher(User): # 既存のUserを継承
    is_admin: bool
    
class Parent(User): # 既存のUserを継承
    pass # 今のところ追加のフィールドはない

# --- 管理画面用APIレスポンススキーマ ---
class UserList(BaseModel):
    teachers: List[Teacher]
    parents: List[Parent]

class ClassList(BaseModel):
    classes: List[Class]

class StudentList(BaseModel):
    students: List[Student]

# --- パスワード変更・リセットに必要なスキーマ --
class PasswordUpdate(BaseModel):
    current_password: str
    new_password: str

class PasswordResetRequest(BaseModel):
    email: str

class PasswordResetConfirm(BaseModel):
    reset_token: str
    new_password: str