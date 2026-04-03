"""
iWallet — Sync Routes
Lightweight endpoints for data hydration and cross-device sync.
"""

from flask import Blueprint, request, jsonify, g
from datetime import datetime
from lib.middleware import require_auth
from lib.firestore_client import (
    get_user_ref, get_user_subcollection, doc_to_dict,
    docs_to_list, get_versions
)

sync_bp = Blueprint('sync', __name__, url_prefix='/api/sync')


@sync_bp.route('/check', methods=['GET'])
@require_auth
def check_versions():
    """
    Lightweight version check — returns current data version counters.
    Client polls this to detect cross-device changes.
    Single Firestore document read.
    """
    versions = get_versions(g.username)
    return jsonify({'versions': versions}), 200


@sync_bp.route('/hydrate', methods=['GET'])
@require_auth
def hydrate_all():
    """
    Full data hydration — returns ALL user data in a single response.
    Called once on login or when a full refresh is needed.
    """
    # Determine which months to hydrate
    # Default: current month + previous month
    now = datetime.now()
    current_month = now.strftime('%Y-%m')

    year = now.year
    month_num = now.month - 1
    if month_num <= 0:
        month_num += 12
        year -= 1
    prev_month = f"{year:04d}-{month_num:02d}"

    months_to_load = request.args.getlist('months') or [current_month, prev_month]

    # ─── Fetch all data in parallel-ish manner ───

    # Transactions (for requested months)
    txn_col = get_user_subcollection(g.username, 'transactions')
    all_transactions = {}
    for month_key in months_to_load:
        docs = txn_col.where('month_key', '==', month_key) \
                       .order_by('date', direction='DESCENDING') \
                       .stream()
        all_transactions[month_key] = docs_to_list(docs)

    # Categories
    cat_col = get_user_subcollection(g.username, 'categories')
    categories = docs_to_list(cat_col.stream())

    # Savings
    sav_col = get_user_subcollection(g.username, 'savings')
    savings = docs_to_list(sav_col.stream())

    # Loans
    loan_col = get_user_subcollection(g.username, 'loans')
    loans = docs_to_list(loan_col.stream())

    # Salary (for requested months)
    salary_col = get_user_subcollection(g.username, 'salary')
    salaries = {}
    for month_key in months_to_load:
        sal_doc = salary_col.document(month_key).get()
        if sal_doc.exists:
            salaries[month_key] = sal_doc.to_dict().get('amount', 0)
        else:
            salaries[month_key] = 0

    # Settings / user profile
    user_doc = get_user_ref(g.username).get()
    settings = {}
    if user_doc.exists:
        data = user_doc.to_dict()
        settings = {
            'username': g.username,
            'display_name': data.get('display_name', g.username),
            'theme': data.get('theme', 'dark'),
            'currency': data.get('currency', 'PHP'),
            'privacy_enabled': data.get('privacy_enabled', False),
            'show_percent': data.get('show_percent', False),
        }

    # Fetch versions
    versions = get_versions(g.username)

    # Determine first_month_key (earliest month the user has a transaction)
    first_txn_docs = list(txn_col.order_by('month_key').limit(1).stream())
    first_month_key = current_month
    if first_txn_docs:
        first_month_key = first_txn_docs[0].to_dict().get('month_key') or current_month

    return jsonify({
        'transactions': all_transactions,
        'categories': categories,
        'savings': savings,
        'loans': loans,
        'salaries': salaries,
        'settings': settings,
        'versions': versions,
        'hydrated_months': months_to_load,
        'first_month_key': first_month_key,
    }), 200


@sync_bp.route('/fetch', methods=['GET'])
@require_auth
def fetch_domain():
    """
    Selective re-fetch for a specific data domain.
    Used when sync/check reveals a version mismatch.
    """
    domain = request.args.get('domain')
    if not domain:
        return jsonify({'error': 'domain parameter required'}), 400

    month = request.args.get('month', datetime.now().strftime('%Y-%m'))

    if domain == 'transactions':
        col = get_user_subcollection(g.username, 'transactions')
        docs = col.where('month_key', '==', month) \
                   .order_by('date', direction='DESCENDING').stream()
        return jsonify({'transactions': docs_to_list(docs), 'month': month}), 200

    elif domain == 'categories':
        col = get_user_subcollection(g.username, 'categories')
        return jsonify({'categories': docs_to_list(col.stream())}), 200

    elif domain == 'savings':
        col = get_user_subcollection(g.username, 'savings')
        return jsonify({'savings': docs_to_list(col.stream())}), 200

    elif domain == 'loans':
        col = get_user_subcollection(g.username, 'loans')
        return jsonify({'loans': docs_to_list(col.stream())}), 200

    elif domain == 'salary':
        sal_doc = get_user_subcollection(g.username, 'salary').document(month).get()
        amount = sal_doc.to_dict().get('amount', 0) if sal_doc.exists else 0
        return jsonify({'salary': amount, 'month': month}), 200

    elif domain == 'settings':
        user_doc = get_user_ref(g.username).get()
        if not user_doc.exists:
            return jsonify({'error': 'User not found'}), 404
        data = user_doc.to_dict()
        settings = {
            'username': g.username,
            'display_name': data.get('display_name', g.username),
            'theme': data.get('theme', 'dark'),
            'currency': data.get('currency', 'PHP'),
            'privacy_enabled': data.get('privacy_enabled', False),
            'show_percent': data.get('show_percent', False),
        }
        return jsonify({'settings': settings}), 200

    else:
        return jsonify({'error': f'Unknown domain: {domain}'}), 400
