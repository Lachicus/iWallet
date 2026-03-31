"""
iWallet — Application Configuration
Loads environment variables and initializes Firebase Admin SDK.
Supports both file-based credentials (local dev) and
base64-encoded credentials (Vercel deployment).
"""

import os
import json
import base64
from dotenv import load_dotenv
import firebase_admin
from firebase_admin import credentials, firestore

load_dotenv()


class Config:
    """Application configuration loaded from environment."""
    
    # Flask
    SECRET_KEY = os.getenv('FLASK_SECRET_KEY', 'dev-secret-key')
    DEBUG = os.getenv('FLASK_DEBUG', '0') == '1'
    
    # JWT
    JWT_SECRET = os.getenv('JWT_SECRET', 'change-this-in-production')
    JWT_ALGORITHM = 'HS256'
    JWT_EXPIRY_DAYS = 30
    
    # Firebase
    FIREBASE_CREDENTIALS_PATH = os.getenv(
        'FIREBASE_CREDENTIALS_PATH', 'firebase-credentials.json'
    )


def init_firebase():
    """
    Initialize Firebase Admin SDK. Tries multiple credential sources:
    1. File-based credentials (local development)
    2. Base64-encoded JSON env var (Vercel deployment)
    3. Application Default Credentials (GCP environments)
    Safe to call multiple times.
    """
    if firebase_admin._apps:
        return

    # Method 1: File-based credentials
    cred_path = Config.FIREBASE_CREDENTIALS_PATH
    if os.path.exists(cred_path):
        cred = credentials.Certificate(cred_path)
        firebase_admin.initialize_app(cred)
        return

    # Method 2: Base64-encoded JSON from environment variable (Vercel)
    cred_base64 = os.getenv('FIREBASE_CREDENTIALS_BASE64')
    if cred_base64:
        try:
            cred_json = base64.b64decode(cred_base64).decode('utf-8')
            cred_dict = json.loads(cred_json)
            cred = credentials.Certificate(cred_dict)
            firebase_admin.initialize_app(cred)
            return
        except Exception as e:
            print(f"⚠️  Failed to parse FIREBASE_CREDENTIALS_BASE64: {e}")

    # Method 4: Individual environment variables for Firebase (for manual population)
    firebase_config = {
        "type": os.getenv('FIREBASE_TYPE', 'service_account'),
        "project_id": os.getenv('FIREBASE_PROJECT_ID'),
        "private_key_id": os.getenv('FIREBASE_PRIVATE_KEY_ID'),
        "private_key": os.getenv('FIREBASE_PRIVATE_KEY', '').replace('\\n', '\n'),
        "client_email": os.getenv('FIREBASE_CLIENT_EMAIL'),
        "client_id": os.getenv('FIREBASE_CLIENT_ID'),
        "auth_uri": os.getenv('FIREBASE_AUTH_URI', 'https://accounts.google.com/o/oauth2/auth'),
        "token_uri": os.getenv('FIREBASE_TOKEN_URI', 'https://oauth2.googleapis.com/token'),
        "auth_provider_x509_cert_url": os.getenv('FIREBASE_AUTH_PROVIDER_X509_CERT_URL', 'https://www.googleapis.com/oauth2/v1/certs'),
        "client_x509_cert_url": os.getenv('FIREBASE_CLIENT_X509_CERT_URL'),
        "universe_domain": os.getenv('FIREBASE_UNIVERSE_DOMAIN', 'googleapis.com')
    }

    # Only attempt if we have core credentials present
    if firebase_config['project_id'] and firebase_config['private_key']:
        try:
            cred = credentials.Certificate(firebase_config)
            firebase_admin.initialize_app(cred)
            return
        except Exception as e:
            print(f"⚠️  Failed to initialize Firebase with individual environment variables: {e}")

    # Fallback: Bare init for GCP Application Default Credentials
    try:
        firebase_admin.initialize_app()
    except Exception:
        pass


def get_db():
    """Get Firestore client instance."""
    return firestore.client()
