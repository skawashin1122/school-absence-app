from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from sqlalchemy import text
from app.security import get_password_hash

def test_login_for_access_token(client: TestClient, db_session: Session):
    hashed_password = get_password_hash("testpassword")
    db_session.execute(
        text("INSERT INTO parents (name, email, password_hash) VALUES (:name, :email, :password_hash)"),
        {"name": "Test Parent", "email": "parent@test.com", "password_hash": hashed_password}
    )
    db_session.commit()
    response = client.post("/api/auth/token", data={"username": "parent@test.com", "password": "testpassword"})
    assert response.status_code == 200
    token = response.json()
    assert "access_token" in token
    assert token["token_type"] == "bearer"

def test_login_wrong_password(client: TestClient, db_session: Session):
    response = client.post("/api/auth/token", data={"username": "parent@test.com", "password": "wrongpassword"})
    assert response.status_code == 401
    assert response.json()["detail"] == "Incorrect username or password"

def test_unauthorized_access(client: TestClient):
    response = client.get("/api/reports/my-history")
    assert response.status_code == 401
    assert response.json()["detail"] == "Not authenticated"