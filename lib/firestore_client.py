"""
iWallet — Firestore Client Helpers
Provides convenience wrappers around Firestore operations.
"""

from config import get_db
from google.cloud.firestore_v1 import SERVER_TIMESTAMP


def get_user_ref(username):
    """Get a reference to a user document."""
    db = get_db()
    return db.collection('users').document(username)


def get_user_subcollection(username, subcollection):
    """Get a reference to a user's subcollection."""
    return get_user_ref(username).collection(subcollection)


def doc_to_dict(doc):
    """Convert a Firestore document snapshot to a dict with the doc ID."""
    if not doc.exists:
        return None
    data = doc.to_dict()
    data['id'] = doc.id
    return data


def docs_to_list(docs):
    """Convert a list/generator of Firestore document snapshots to a list of dicts."""
    return [doc_to_dict(doc) for doc in docs if doc.exists]


def timestamp():
    """Return Firestore server timestamp sentinel."""
    return SERVER_TIMESTAMP
