"""
iWallet — Share Routes
Generate shareable financial insights (text only).
Image generation is handled client-side via Canvas API.
"""

from flask import Blueprint, request, jsonify, g
from datetime import datetime
from collections import defaultdict
from lib.middleware import require_auth
from lib.firestore_client import get_user_subcollection, get_user_ref

share_bp = Blueprint('share', __name__, url_prefix='/api/share')


def compute_insights(transactions, salary_amount, username, month, savings_goals=None):
    """Generate data-driven insight strings from transaction data."""
    insights = []
    savings_goals = savings_goals or []

    total_expenses = sum(t.get('amount', 0) for t in transactions if t.get('type') == 'expense')
    total_income = sum(t.get('amount', 0) for t in transactions if t.get('type') == 'income')
    effective_income = salary_amount + total_income

    # Category breakdown
    by_category = defaultdict(float)
    for t in transactions:
        if t.get('type') == 'expense':
            by_category[t.get('category_name', 'Unknown')] += t.get('amount', 0)

    # Today's transactions
    today = datetime.now().strftime('%Y-%m-%d')
    today_txns = [t for t in transactions if t.get('date').strftime('%Y-%m-%d') == today] if transactions and hasattr(transactions[0].get('date'), 'strftime') else []
    today_total = sum(t.get('amount', 0) for t in today_txns if t.get('type') == 'expense')

    # Burn rate insights
    if effective_income > 0:
        burn_pct = (total_expenses / effective_income) * 100
        now = datetime.now()
        day_of_month = now.day

        if burn_pct > 90:
            insights.append({
                'id': 'burn_critical',
                'emoji': '🚨',
                'title': 'Budget Emergency!',
                'text': f"{username}, you've burned through {burn_pct:.0f}% of your income!",
                'severity': 'critical',
                'template': 1,
            })
        elif burn_pct > 70:
            insights.append({
                'id': 'burn_high',
                'emoji': '⚠️',
                'title': 'Code Red',
                'text': f"{username}, {burn_pct:.0f}% of your salary is gone by day {day_of_month}.",
                'severity': 'warning',
                'template': 1,
            })
        elif burn_pct > 50:
            insights.append({
                'id': 'burn_mid',
                'emoji': '💸',
                'title': 'Halfway There',
                'text': f"{username}, you've spent {burn_pct:.0f}% of your income already.",
                'severity': 'info',
                'template': 2,
            })
        elif burn_pct < 30:
            savings_amt = effective_income - total_expenses
            import random
            insights.append({
                'id': 'savings_champ',
                'emoji': '🎉',
                'title': 'Savings Champion!',
                'text': f"Great job {username}! You've saved ₱{savings_amt:,.0f} this month!",
                'severity': 'positive',
                'template': random.choice([3, 12, 9]),
            })

    # Top category insight
    if by_category:
        import random
        top_cat = max(by_category, key=by_category.get)
        top_amount = by_category[top_cat]
        if effective_income > 0:
            top_pct = (top_amount / effective_income) * 100
            insights.append({
                'id': 'top_category',
                'emoji': '📊',
                'title': 'Top Spending Category',
                'text': f"{username}, you spent {top_pct:.0f}% of your income on {top_cat}!",
                'severity': 'info',
                'template': random.choice([2, 5, 11]),
            })

    # Biggest single expense
    expenses = [t for t in transactions if t.get('type') == 'expense']
    if expenses:
        import random
        biggest = max(expenses, key=lambda t: t.get('amount', 0))
        insights.append({
            'id': 'biggest_expense',
            'emoji': '💰',
            'title': 'Biggest Expense',
            'text': f"{username}, your largest spend: ₱{biggest['amount']:,.0f} on {biggest.get('category_name', 'Unknown')}",
            'severity': 'info',
            'template': random.choice([7, 10]),
        })

    # Remaining budget
    if effective_income > 0:
        remaining = effective_income - total_expenses
        import random
        if remaining > 0:
            insights.append({
                'id': 'remaining',
                'emoji': '💵',
                'title': 'Budget Remaining',
                'text': f"{username}, you still have ₱{remaining:,.0f} left for the rest of this month.",
                'severity': 'info',
                'template': random.choice([8, 11, 9]),
            })

    # 13. Salary Gone in 60 Seconds
    if salary_amount > 0:
        insights.append({
            'id': 'salary_gone',
            'emoji': '💸',
            'title': 'Salary Gone in 60 Seconds',
            'text': f"{{val}} just entered the chat...",
            'template': 13,
            'data': {
                'val': salary_amount,
                'items': [
                    {'name': 'Groceries', 'val': by_category.get('Groceries', 0)},
                    {'name': 'Food cravings', 'val': by_category.get('Food', 0) + by_category.get('Dining', 0)},
                    {'name': 'Random wants', 'val': by_category.get('Shopping', 0) + by_category.get('Entertainment', 0)},
                    {'name': 'Remaining balance', 'val': effective_income - total_expenses}
                ]
            }
        })

    # 14. Hobby Heist
    if by_category:
        hobby_cats = ['Gaming', 'Hobbies', 'Entertainment', 'Subscription', 'Sports', 'Hobby']
        found_hobby = next((c for c in hobby_cats if c in by_category), None)
        if not found_hobby:
            found_hobby = max(by_category, key=by_category.get)
        
        hobby_amount = by_category[found_hobby]
        if salary_amount > 0:
            hobby_pct = (hobby_amount / salary_amount) * 100
            insights.append({
                'id': 'hobby_heist',
                'emoji': '🕵️',
                'title': 'Hobby Heist Detected',
                'text': f"{username} spent {hobby_pct:.0f}% of their salary on {found_hobby}...",
                'template': 14,
                'data': {
                    'suspect': username,
                    'damage': hobby_amount,
                    'hobby': found_hobby
                }
            })

    # 15. Financial Personality Test
    insights.append({
        'id': 'personality_test',
        'emoji': '🧠',
        'title': 'What Kind of Spender Are You?',
        'text': "A. 'I deserve this.' 😌 | B. 'It's on sale!' 🏷️ | C. 'Last one, I promise.' 🤞 | D. 'Future me will handle it.' 💀",
        'template': 15
    })

    # 16. Expectation vs Reality
    if savings_goals:
        goal = savings_goals[0]
        insights.append({
            'id': 'expectation_reality',
            'emoji': '📉',
            'title': 'Expectation vs Reality',
            'text': "Somewhere along the way... things happened.",
            'template': 16,
            'data': {
                'expected': goal.get('target_amount', 0),
                'actual': goal.get('current_amount', 0)
            }
        })

    # 17. Daily Expenses (if there are any today)
    if today_txns:
        insights.append({
            'id': 'daily_damage',
            'emoji': '🍜',
            'title': 'Where Did My Money Go Today?',
            'text': f"Total damage: {{val}}",
            'template': 17,
            'data': {
                'val': today_total,
                'items': [{'name': t['category_name'], 'val': t['amount']} for t in today_txns[:4]],
            }
        })

    # Monthly Summary
    insights.append({
        'id': 'monthly_summary',
        'emoji': '📋',
        'title': 'Monthly Summary',
        'text': f"{username}, your income: ₱{effective_income:,.0f} | spent: ₱{total_expenses:,.0f}",
        'severity': 'info',
        'template': 4,
    })

    return insights


@share_bp.route('/insights', methods=['GET'])
@require_auth
def get_insights():
    """Get generated insight texts for a given month."""
    month = request.args.get('month')
    if not month:
        month = datetime.now().strftime('%Y-%m')

    # Fetch transactions
    txn_col = get_user_subcollection(g.username, 'transactions')
    txns_raw = list(txn_col.where('month_key', '==', month).stream())
    transactions = []
    for doc in txns_raw:
        t = doc.to_dict()
        t['id'] = doc.id
        transactions.append(t)

    # Fetch salary
    salary_doc = get_user_subcollection(g.username, 'salary').document(month).get()
    salary_amount = salary_doc.to_dict().get('amount', 0) if salary_doc.exists else 0

    # Fetch savings goals
    savings_col = get_user_subcollection(g.username, 'savings')
    savings_raw = list(savings_col.limit(5).stream())
    savings_goals = [doc.to_dict() for doc in savings_raw]

    insights = compute_insights(transactions, salary_amount, g.username, month, savings_goals)

    return jsonify({'insights': insights, 'month': month}), 200
