from sqlalchemy import (Boolean, Column, Integer, String, Date, ForeignKey, Enum,
                        Text, DateTime, Table)
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
import enum

from .database import Base

class AbsenceTypeEnum(str, enum.Enum):
    absence = "absence"
    late = "late"

class ReasonCategoryEnum(str, enum.Enum):
    sick = "sick"
    family_matter = "family_matter"
    other = "other"

class StatusEnum(str, enum.Enum):
    pending = "pending"
    approved = "approved"
    rejected = "rejected"

teacher_class_associations = Table(
    'teacher_class_associations', Base.metadata,
    Column('teacher_id', Integer, ForeignKey('teachers.id'), primary_key=True),
    Column('class_id', Integer, ForeignKey('classes.id'), primary_key=True)
)
student_parent_associations = Table(
    'student_parent_associations', Base.metadata,
    Column('student_id', Integer, ForeignKey('students.id'), primary_key=True),
    Column('parent_id', Integer, ForeignKey('parents.id'), primary_key=True)
)

class School(Base):
    __tablename__ = "schools"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    teachers = relationship("Teacher", back_populates="school")
    classes = relationship("Class", back_populates="school")

class Teacher(Base):
    __tablename__ = "teachers"
    id = Column(Integer, primary_key=True, index=True)
    school_id = Column(Integer, ForeignKey("schools.id"), nullable=False)
    name = Column(String, nullable=False)
    email = Column(String, unique=True, index=True, nullable=False)
    password_hash = Column(String, nullable=False)
    is_admin = Column(Boolean, default=False)
    school = relationship("School", back_populates="teachers")
    classes = relationship("Class", secondary=teacher_class_associations, back_populates="teachers")

class Class(Base):
    __tablename__ = "classes"
    id = Column(Integer, primary_key=True, index=True)
    school_id = Column(Integer, ForeignKey("schools.id"), nullable=False)
    grade = Column(Integer, nullable=False)
    class_name = Column(String, nullable=False)
    academic_year = Column(Integer, nullable=False)
    school = relationship("School", back_populates="classes")
    students = relationship("Student", back_populates="class_")
    teachers = relationship("Teacher", secondary=teacher_class_associations, back_populates="classes")

class Parent(Base):
    __tablename__ = "parents"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    email = Column(String, unique=True, index=True, nullable=False)
    password_hash = Column(String, nullable=False)
    children = relationship("Student", secondary=student_parent_associations, back_populates="parents")

class Student(Base):
    __tablename__ = "students"
    id = Column(Integer, primary_key=True, index=True)
    class_id = Column(Integer, ForeignKey("classes.id"))
    name = Column(String, nullable=False)
    student_number = Column(String)
    class_ = relationship("Class", back_populates="students")
    parents = relationship("Parent", secondary=student_parent_associations, back_populates="children")
    absence_records = relationship("AbsenceRecord", back_populates="student")

class AbsenceRecord(Base):
    __tablename__ = "absence_records"
    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id"), nullable=False)
    reported_by_parent_id = Column(Integer, ForeignKey("parents.id"), nullable=False)
    absence_type = Column(Enum(AbsenceTypeEnum), nullable=False)
    absence_date = Column(Date, nullable=False)
    reason_category = Column(Enum(ReasonCategoryEnum), nullable=False)
    reason_detail = Column(Text)
    status = Column(Enum(StatusEnum), nullable=False, default=StatusEnum.pending)
    approved_by_teacher_id = Column(Integer, ForeignKey("teachers.id"))
    reported_at = Column(DateTime(timezone=True), server_default=func.now())
    student = relationship("Student", back_populates="absence_records")
    reporter = relationship("Parent")
    approver = relationship("Teacher")