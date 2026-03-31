"""
iWallet — Reports Routes
Monthly summaries and trend analytics.
"""

from flask import Blueprint, request, jsonify, g
from datetime import datetime
from collections import defaultdict
from lib.middleware import require_auth
from lib.firestore_client import get_user_subcollection, doc_to_dict

reports_bp = Blueprint('reports', __name__, url_prefix='/api/reports')


@reports_bp.route('/monthly', methods=['GET'])
@require_auth
def monthly_report():
    """
    Get a monthly financial summary including:
    - Total income, total expenses, balance
    - Category breakdown
    - Daily spending pattern
    """
    month = request.args.get('month')
    if not month:
        month = datetime.now().strftime('%Y-%m')

    # Fetch transactions
    txn_col = get_user_subcollection(g.username, 'transactions')
    txns = list(txn_col.where('month_key', '==', month).stream())

    # Determine first_month_key (earliest month the user has a transaction)
    first_txn_docs = list(txn_col.order_by('month_key').limit(1).stream())
    first_month_key = month
    if first_txn_docs:
        first_month_key = first_txn_docs[0].to_dict().get('month_key') or month

    # Fetch salary
    salary_doc = get_user_subcollection(g.username, 'salary').document(month).get()
    salary_amount = 0
    if salary_doc.exists:
        salary_amount = salary_doc.to_dict().get('amount', 0)

    # Compute totals
    total_income = 0
    total_expenses = 0
    by_category = defaultdict(lambda: {'amount': 0, 'count': 0, 'name': '', 'icon': '', 'color': ''})
    daily_spending = defaultdict(float)

    for doc in txns:
        t = doc.to_dict()
        amount = t.get('amount', 0)

        if t.get('type') == 'income':
            total_income += amount
        else:
            total_expenses += amount
            cat_id = t.get('category_id', 'unknown')
            by_category[cat_id]['amount'] += amount
            by_category[cat_id]['count'] += 1
            by_category[cat_id]['name'] = t.get('category_name', 'Unknown')

            # Daily spending
            date = t.get('date')
            if date:
                if hasattr(date, 'strftime'):
                    day_key = date.strftime('%Y-%m-%d')
                else:
                    day_key = str(date)[:10]
                daily_spending[day_key] += amount

    # Sort categories by amount descending
    category_breakdown = sorted(
        [{'category_id': k, **v} for k, v in by_category.items()],
        key=lambda x: x['amount'],
        reverse=True
    )

    # Add percentage to each category
    for cat in category_breakdown:
        cat['percentage'] = round((cat['amount'] / total_expenses * 100), 1) if total_expenses > 0 else 0

    effective_income = salary_amount + total_income

    return jsonify({
        'month': month,
        'first_month_key': first_month_key,
        'salary': salary_amount,
        'total_income': round(total_income, 2),
        'total_expenses': round(total_expenses, 2),
        'effective_income': round(effective_income, 2),
        'balance': round(effective_income - total_expenses, 2),
        'transaction_count': len(txns),
        'category_breakdown': category_breakdown,
        'daily_spending': dict(daily_spending),
        'burn_rate': round((total_expenses / effective_income * 100), 1) if effective_income > 0 else 0,
    }), 200


@reports_bp.route('/trends', methods=['GET'])
@require_auth
def trends_report():
    """
    Get multi-month trend data for the last N months.
    Returns monthly totals for income and expenses.
    """
    months_count = int(request.args.get('months', 6))
    months_count = min(months_count, 12)  # Cap at 12

    now = datetime.now()
    monthly_data = []

    for i in range(months_count):
        # Calculate month key going backwards
        year = now.year
        month_num = now.month - i
        while month_num <= 0:
            month_num += 12
            year -= 1
        month_key = f"{year:04d}-{month_num:02d}"

        # Fetch transactions for this month
        txn_col = get_user_subcollection(g.username, 'transactions')
        txns = list(txn_col.where('month_key', '==', month_key).stream())

        # Fetch salary
        salary_doc = get_user_subcollection(g.username, 'salary').document(month_key).get()
        salary = salary_doc.to_dict().get('amount', 0) if salary_doc.exists else 0

        total_income = 0
        total_expenses = 0
        for doc in txns:
            t = doc.to_dict()
            if t.get('type') == 'income':
                total_income += t.get('amount', 0)
            else:
                total_expenses += t.get('amount', 0)

        monthly_data.append({
            'month': month_key,
            'salary': salary,
            'income': round(total_income, 2),
            'expenses': round(total_expenses, 2),
            'balance': round(salary + total_income - total_expenses, 2),
        })

    return jsonify({'trends': monthly_data}), 200
