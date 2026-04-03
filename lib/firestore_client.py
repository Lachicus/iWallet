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


# ─── Sync Version Helpers ────────────────────────────────────────────────────

SYNC_DOMAINS = ('transactions', 'categories', 'savings', 'loans', 'salary', 'settings')


def get_sync_ref(username):
    """Get a reference to the user's sync_meta document."""
    return get_user_ref(username).collection('sync_meta').document('versions')


def bump_version(username, domain):
    """
    Increment the version counter for a data domain.
    Uses Firestore increment to avoid read-modify-write races.
    """
    from google.cloud.firestore_v1 import Increment
    ref = get_sync_ref(username)
    ref.set({domain: Increment(1), 'updated_at': SERVER_TIMESTAMP}, merge=True)


def get_versions(username):
    """
    Read all domain version counters in a single document read.
    Returns dict like {'transactions': 42, 'categories': 5, ...}
    """
    ref = get_sync_ref(username)
    doc = ref.get()
    if not doc.exists:
        return {d: 0 for d in SYNC_DOMAINS}
    data = doc.to_dict()
    return {d: data.get(d, 0) for d in SYNC_DOMAINS}
