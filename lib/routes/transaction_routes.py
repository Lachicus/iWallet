"""
iWallet — Transaction Routes
Full CRUD for daily transactions.
"""

from flask import Blueprint, request, jsonify, g
from lib.middleware import require_auth
from lib.firestore_client import get_user_subcollection, doc_to_dict, docs_to_list, timestamp, bump_version
from lib.validators import (
    validate_required, validate_amount, validate_month_key,
    validate_transaction_type, sanitize_string
)
from datetime import datetime

txn_bp = Blueprint('transactions', __name__, url_prefix='/api/transactions')


@txn_bp.route('', methods=['GET'])
@require_auth
def get_transactions():
    """Get all transactions for a given month."""
    month = request.args.get('month')
    if not month:
        # Default to current month
        month = datetime.now().strftime('%Y-%m')

    valid, err = validate_month_key(month)
    if not valid:
        return jsonify({'error': err}), 400

    col = get_user_subcollection(g.username, 'transactions')
    docs = col.where('month_key', '==', month).order_by('date', direction='DESCENDING').stream()

    transactions = docs_to_list(docs)
    return jsonify({'transactions': transactions, 'month': month}), 200


@txn_bp.route('', methods=['POST'])
@require_auth
def create_transaction():
    """Create a new transaction."""
    data = request.get_json(silent=True) or {}

    # Validate required fields
    valid, err = validate_required(data, ['amount', 'category_id', 'category_name', 'type'])
    if not valid:
        return jsonify({'error': err}), 400

    valid, err = validate_amount(data['amount'])
    if not valid:
        return jsonify({'error': err}), 400

    valid, err = validate_transaction_type(data['type'])
    if not valid:
        return jsonify({'error': err}), 400

    # Parse date or use today
    date_str = data.get('date')
    if date_str:
        try:
            txn_date = datetime.strptime(date_str, '%Y-%m-%d')
        except ValueError:
            return jsonify({'error': 'Date must be in YYYY-MM-DD format'}), 400
    else:
        txn_date = datetime.now()

    month_key = txn_date.strftime('%Y-%m')

    txn_data = {
        'amount': round(float(data['amount']), 2),
        'category_id': data['category_id'],
        'category_name': sanitize_string(data['category_name'], 50),
        'note': sanitize_string(data.get('note', ''), 200),
        'type': data['type'],
        'date': txn_date,
        'month_key': month_key,
        'created_at': timestamp(),
    }

    col = get_user_subcollection(g.username, 'transactions')
    client_id = data.get('client_id')

    if client_id:
        doc_ref = col.document(client_id)
        if doc_ref.get().exists:
            txn_data['id'] = client_id
            return jsonify({'message': 'Transaction already synced', 'transaction': txn_data}), 200
        doc_ref.set(txn_data)
        txn_data['id'] = client_id
    else:
        _, doc_ref = col.add(txn_data)
        txn_data['id'] = doc_ref.id

    if txn_data['type'] == 'savings':
        savings_col = get_user_subcollection(g.username, 'savings')
        savings_doc = savings_col.document(txn_data['category_id']).get()
        if savings_doc.exists:
            current = savings_doc.to_dict().get('current_amount', 0)
            savings_doc.reference.update({'current_amount': current + txn_data['amount'], 'updated_at': timestamp()})
            bump_version(g.username, 'savings')

    bump_version(g.username, 'transactions')
    return jsonify({'message': 'Transaction created', 'transaction': txn_data}), 201


@txn_bp.route('/<txn_id>', methods=['PUT'])
@require_auth
def update_transaction(txn_id):
    """Update an existing transaction."""
    data = request.get_json(silent=True) or {}

    col = get_user_subcollection(g.username, 'transactions')
    doc_ref = col.document(txn_id)
    doc = doc_ref.get()

    if not doc.exists:
        return jsonify({'error': 'Transaction not found'}), 404

    # Conflict Resolution: Last Write Wins
    action_ts = data.get('action_timestamp')
    if action_ts:
        try:
            client_dt = datetime.fromtimestamp(int(action_ts) / 1000.0)
            server_ts = doc.to_dict().get('updated_at') or doc.to_dict().get('created_at')
            # Firestore timestamps may be datetimes with tzinfo
            if server_ts:
                # Naive comparison workaround if needed, or convert both to UTC timestamps
                server_stamp = server_ts.timestamp()
                client_stamp = client_dt.timestamp()
                if client_stamp < server_stamp:
                    return jsonify({'message': 'Update ignored (conflict)', 'transaction': doc_to_dict(doc)}), 200
        except Exception:
            pass

    update_data = {}

    if 'amount' in data:
        valid, err = validate_amount(data['amount'])
        if not valid:
            return jsonify({'error': err}), 400
        update_data['amount'] = round(float(data['amount']), 2)

    if 'type' in data:
        valid, err = validate_transaction_type(data['type'])
        if not valid:
            return jsonify({'error': err}), 400
        update_data['type'] = data['type']

    if 'category_id' in data:
        update_data['category_id'] = data['category_id']
    if 'category_name' in data:
        update_data['category_name'] = sanitize_string(data['category_name'], 50)
    if 'note' in data:
        update_data['note'] = sanitize_string(data['note'], 200)

    if 'date' in data:
        try:
            txn_date = datetime.strptime(data['date'], '%Y-%m-%d')
            update_data['date'] = txn_date
            update_data['month_key'] = txn_date.strftime('%Y-%m')
        except ValueError:
            return jsonify({'error': 'Date must be in YYYY-MM-DD format'}), 400

    if not update_data:
        return jsonify({'error': 'No fields to update'}), 400

    update_data['updated_at'] = timestamp()
    doc_ref.update(update_data)

    if doc.to_dict().get('type') == 'savings' and 'amount' in update_data:
        old_amount = doc.to_dict().get('amount', 0)
        new_amount = update_data['amount']
        diff = new_amount - old_amount
        savings_col = get_user_subcollection(g.username, 'savings')
        savings_doc = savings_col.document(doc.to_dict().get('category_id')).get()
        if savings_doc.exists:
            current = savings_doc.to_dict().get('current_amount', 0)
            savings_doc.reference.update({'current_amount': max(0, current + diff), 'updated_at': timestamp()})

    bump_version(g.username, 'transactions')
    updated_doc = doc_to_dict(doc_ref.get())
    return jsonify({'message': 'Transaction updated', 'transaction': updated_doc}), 200


@txn_bp.route('/<txn_id>', methods=['DELETE'])
@require_auth
def delete_transaction(txn_id):
    """Delete a transaction."""
    col = get_user_subcollection(g.username, 'transactions')
    doc_ref = col.document(txn_id)
    doc = doc_ref.get()
    data = request.get_json(silent=True) or {}

    if not doc.exists:
        return jsonify({'error': 'Transaction not found'}), 404

    # Delete Conflict Resolution
    action_ts = data.get('action_timestamp')
    if action_ts:
        try:
            client_dt = datetime.fromtimestamp(int(action_ts) / 1000.0)
            server_ts = doc.to_dict().get('updated_at') or doc.to_dict().get('created_at')
            if server_ts:
                server_stamp = server_ts.timestamp()
                client_stamp = client_dt.timestamp()
                if client_stamp < server_stamp:
                    return jsonify({'message': 'Delete ignored (conflict)'}), 200
        except Exception:
            pass

    txn_data = doc_ref.get().to_dict()
    doc_ref.delete()

    if txn_data.get('type') == 'savings':
        savings_col = get_user_subcollection(g.username, 'savings')
        savings_doc = savings_col.document(txn_data.get('category_id')).get()
        if savings_doc.exists:
            current = savings_doc.to_dict().get('current_amount', 0)
            savings_doc.reference.update({'current_amount': max(0, current - txn_data.get('amount', 0)), 'updated_at': timestamp()})
            bump_version(g.username, 'savings')

    bump_version(g.username, 'transactions')
    return jsonify({'message': 'Transaction deleted'}), 200
