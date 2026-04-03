"""
iWallet — Flask Application Entry Point
Registers all blueprints and serves the SPA shell.
"""

import os
from flask import Flask, send_from_directory, send_file
from flask.json.provider import DefaultJSONProvider
from google.cloud.firestore_v1.transforms import Sentinel
from flask_cors import CORS
from config import Config, init_firebase

class CustomJSONProvider(DefaultJSONProvider):
    def default(self, o):
        if isinstance(o, Sentinel):
            return "SERVER_TIMESTAMP"
        return super().default(o)

# Initialize Firebase
init_firebase()

# Create Flask app
app = Flask(
    __name__,
    static_folder='static',
    template_folder='templates'
)
app.json = CustomJSONProvider(app)
app.config.from_object(Config)

# Enable CORS for API routes
CORS(app, resources={r"/api/*": {"origins": "*"}})

# ─── Register Blueprints ─────────────────────────────────────────────────────

from lib.routes.auth_routes import auth_bp
from lib.routes.transaction_routes import txn_bp
from lib.routes.category_routes import cat_bp
from lib.routes.salary_routes import salary_bp
from lib.routes.savings_routes import savings_bp
from lib.routes.loans_routes import loans_bp
from lib.routes.reports_routes import reports_bp
from lib.routes.share_routes import share_bp
from lib.routes.settings_routes import settings_bp
from lib.routes.sync_routes import sync_bp

app.register_blueprint(auth_bp)
app.register_blueprint(txn_bp)
app.register_blueprint(cat_bp)
app.register_blueprint(salary_bp)
app.register_blueprint(savings_bp)
app.register_blueprint(loans_bp)
app.register_blueprint(reports_bp)
app.register_blueprint(share_bp)
app.register_blueprint(settings_bp)
app.register_blueprint(sync_bp)


# ─── SPA Shell Route ─────────────────────────────────────────────────────────

@app.route('/')
def index():
    """Serve the SPA shell."""
    return send_file('templates/index.html')


@app.route('/favicon.ico')
def favicon():
    """Serve favicon."""
    return send_from_directory('static/img', 'logo.png', mimetype='image/png')


# ─── Error Handlers ──────────────────────────────────────────────────────────

@app.errorhandler(404)
def not_found(e):
    """Return the SPA shell for any unmatched routes (client-side routing)."""
    # If it's an API route, return JSON 404
    from flask import request
    if request.path.startswith('/api/'):
        return {'error': 'Endpoint not found'}, 404
    # Otherwise serve the SPA shell
    return send_file('templates/index.html')


@app.errorhandler(500)
def server_error(e):
    return {'error': 'Internal server error'}, 500


# ─── Run ──────────────────────────────────────────────────────────────────────

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5000))
    app.run(
        host='0.0.0.0',
        port=port,
        debug=Config.DEBUG
    )
