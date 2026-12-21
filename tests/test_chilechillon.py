import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.main import app
from app.core.database import Base, get_db

# Use a test SQLite database
SQLALCHEMY_DATABASE_URL = "sqlite:///./test.db"

engine = create_engine(
    SQLALCHEMY_DATABASE_URL, connect_args={"check_same_thread": False}
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

def override_get_db():
    try:
        db = TestingSessionLocal()
        yield db
    finally:
        db.close()

app.dependency_overrides[get_db] = override_get_db

@pytest.fixture(scope="module")
def setup_db():
    # Create the test DB and tables
    Base.metadata.create_all(bind=engine)
    yield
    # Drop the tables after tests finish
    Base.metadata.drop_all(bind=engine)

@pytest.fixture(scope="module")
def client(setup_db):
    with TestClient(app) as c:
        yield c

def test_submit_chilechillon_form_success(client):
    response = client.post(
        "/api/contact/chilechillon",
        json={
            "nombre": "Test User",
            "apellido": "De Prueba",
            "email": "test@elchilechillon.com.mx",
            "telefono": "+52 33 1234 5678",
            "perfil": "usuario_final",
            "mensaje": "Me encantan sus salsas gourmet!"
        }
    )
    assert response.status_code == 200
    data = response.json()
    assert data["message"] == "Formulario recibido correctamente"

def test_submit_chilechillon_form_invalid_email(client):
    response = client.post(
        "/api/contact/chilechillon",
        json={
            "nombre": "Test User",
            "apellido": "",
            "email": "invalid-email",
            "telefono": "+52 33 1234 5678",
            "perfil": "usuario_final",
            "mensaje": ""
        }
    )
    assert response.status_code == 422 # Validation Error

def test_get_chile_chillon_reviews(client):
    response = client.get("/api/contact/reviews/chilechillon")
    assert response.status_code == 200
    data = response.json()
    assert "rating" in data
    assert "user_ratings_total" in data
    assert "reviews" in data
    assert isinstance(data["reviews"], list)
    assert len(data["reviews"]) > 0
    # Check fields in first review candidate
    first_review = data["reviews"][0]
    assert "name" in first_review
    assert "initials" in first_review
    assert "tag" in first_review
    assert "stars" in first_review
    assert "text" in first_review




