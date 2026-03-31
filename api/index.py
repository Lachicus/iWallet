"""
iWallet — Vercel Serverless Entry Point
Exposes the Flask WSGI app for Vercel's Python runtime.
"""

import sys
import os

# Add project root to path so we can import app
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import app

# Vercel looks for the `app` WSGI variable
