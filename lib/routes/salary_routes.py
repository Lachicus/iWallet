"""
iWallet — Salary Routes
Manage monthly salary entries.
"""

from flask import Blueprint, request, jsonify, g
from datetime import datetime
from lib.middleware import require_auth
from lib.firestore_client import get_user_subcollection, doc_to_dict, timestamp, bump_version
from lib.validators import validate_amount, validate_month_key

salary_bp = Blueprint('salary', __name__, url_prefix='/api/salary')


@salary_bp.route('', methods=['GET'])
@require_auth
def get_salary():
    """Get salary for a given month."""
    month = request.args.get('month')
    if not month:
        month = datetime.now().strftime('%Y-%m')

    valid, err = validate_month_key(month)
    if not valid:
        return jsonify({'error': err}), 400

    col = get_user_subcollection(g.username, 'salary')
    doc = col.document(month).get()

    if not doc.exists:
        return jsonify({'salary': None, 'month': month}), 200

    salary = doc_to_dict(doc)
    return jsonify({'salary': salary, 'month': month}), 200


@salary_bp.route('', methods=['POST'])
@require_auth
def set_salary():
    """Set or update salary for a given month."""
    data = request.get_json(silent=True) or {}

    amount = data.get('amount')
    month = data.get('month')

    if not month:
        month = datetime.now().strftime('%Y-%m')

    valid, err = validate_month_key(month)
    if not valid:
        return jsonify({'error': err}), 400

    valid, err = validate_amount(amount)
    if not valid:
        return jsonify({'error': err}), 400

    col = get_user_subcollection(g.username, 'salary')
    doc_ref = col.document(month)

    salary_data = {
        'amount': round(float(amount), 2),
        'month_key': month,
        'updated_at': timestamp(),
    }

    if not doc_ref.get().exists:
        salary_data['created_at'] = timestamp()

    doc_ref.set(salary_data, merge=True)

    bump_version(g.username, 'salary')
    salary = doc_to_dict(doc_ref.get())
    return jsonify({'message': 'Salary updated', 'salary': salary}), 200
