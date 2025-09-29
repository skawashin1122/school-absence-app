from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from sqlalchemy import text
from app.security import get_password_hash

def get_auth_token(client: TestClient, db: Session, role: str = "parent") -> str:
    email = f"{role}@test.com"
    password = "testpassword"
    hashed_password = get_password_hash(password)
    if role == "parent":
        db.execute(text("INSERT INTO parents (name, email, password_hash) VALUES (:name, :email, :password_hash)"),
                   {"name": "Test Parent", "email": email, "password_hash": hashed_password})
    else:
        db.execute(text("INSERT INTO schools (name) VALUES ('Test School')"))
        db.execute(text("INSERT INTO teachers (name, email, password_hash, school_id) VALUES (:name, :email, :password_hash, 1)"),
                   {"name": "Test Teacher", "email": email, "password_hash": hashed_password})
    db.commit()
    response = client.post("/api/auth/token", data={"username": email, "password": password})
    return response.json()["access_token"]

def test_create_absence_report(client: TestClient, db_session: Session):
    token = get_auth_token(client, db_session, "parent")
    headers = {"Authorization": f"Bearer {token}"}
    db_session.execute(text("INSERT INTO students (name, class_id) VALUES ('Test Student', null)"))
    db_session.commit()
    report_data = {
        "student_id": 1, "absence_type": "absence", "absence_date": "2025-08-23", "reason_category": "sick"
    }
    response = client.post("/api/reports", headers=headers, json=report_data)
    assert response.status_code == 201
    data = response.json()
    assert data["student"]["name"] == "Test Student"
    assert data["status"] == "pending"

def test_teacher_can_confirm_report(client: TestClient, db_session: Session):
    parent_token = get_auth_token(client, db_session, "parent")
    teacher_token = get_auth_token(client, db_session, "teacher")
    parent_headers = {"Authorization": f"Bearer {parent_token}"}
    db_session.execute(text("INSERT INTO students (name, class_id) VALUES ('Another Student', null)"))
    db_session.commit()
    report_data = {"student_id": 1, "absence_type": "absence", "absence_date": "2025-08-24", "reason_category": "family_matter"}
    create_response = client.post("/api/reports", headers=parent_headers, json=report_data)
    assert create_response.status_code == 201
    report_id = create_response.json()["id"]
    teacher_headers = {"Authorization": f"Bearer {teacher_token}"}
    confirm_response = client.put(f"/api/reports/{report_id}/confirm", headers=teacher_headers, json={"status": "approved"})
    assert confirm_response.status_code == 200
    assert confirm_response.json()["status"] == "approved"