# <p align="center">💳 iWallet</p>

<p align="center">
  <img src="static/img/hero.png" alt="iWallet Banner" width="800">
</p>

<p align="center">
  <strong>Your smart budget companion, reimagined for security and simplicity.</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Python-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python">
  <img src="https://img.shields.io/badge/Flask-000000?style=for-the-badge&logo=flask&logoColor=white" alt="Flask">
  <img src="https://img.shields.io/badge/Firebase-FFCA28?style=for-the-badge&logo=firebase&logoColor=black" alt="Firebase">
  <img src="https://img.shields.io/badge/Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white" alt="Vercel">
  <img src="https://img.shields.io/badge/License-MIT-green?style=for-the-badge" alt="MIT License">
</p>

---

## ✨ Key Features

- **📊 Comprehensive Dashboard**: Get a birds-eye view of your finances with dynamic charts and spending summaries.
- **💸 Transaction Management**: Effortlessly track your income and expenses with detailed categories and tags.
- **🏦 Savings Goals**: Create and track your progress towards financial goals with the piggy-bank feature.
- **💳 Loan Tracking**: Manage your debts and loans in one central location.
- **📑 Advanced Reporting**: Generate detailed financial reports with interactive line charts and breakdown analysis.
- **🤝 Financial Sharing**: Securely share your financial data or specific transactions with others.
- **☁️ Firebase Integration**: Real-time data synchronization across all your devices using Google Firebase.
- **🌐 Progressive Web App (PWA)**: Install iWallet on your phone or desktop for a native-app-like experience.

## 🛠️ Technology Stack

- **Backend**: [Python (Flask)](https://flask.palletsprojects.com/)
- **Database**: [Google Firebase / Firestore](https://firebase.google.com/)
- **Authentication**: JWT & Bcrypt
- **Frontend**: HTML5, Vanilla JavaScript (ES6+), [FontAwesome](https://fontawesome.com/)
- **Styling**: Modern CSS with CSS Variables (Variables, Components, Layout)
- **Features**: PWA, Responsive Design, Interactive Charts

## 🚀 Getting Started

To get a local copy up and running, follow these simple steps:

### Prerequisites

- Python 3.8+
- A Google Firebase Project

### Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/yourusername/iWallet.git
   cd iWallet
   ```

2. **Set up a virtual environment**
   ```bash
   python -m venv venv
   source venv/bin/activate  # On Windows: venv\Scripts\activate
   ```

3. **Install dependencies**
   ```bash
   pip install -r requirements.txt
   ```

4. **Environment Variables**
   Create a `.env` file in the root directory and add your Firebase credentials:
   ```bash
   FLASK_SECRET_KEY=your-secret-key
   JWT_SECRET=your-jwt-secret
   FIREBASE_PROJECT_ID=your-project-id
   FIREBASE_PRIVATE_KEY=your-private-key
   FIREBASE_CLIENT_EMAIL=your-client-email
   # ... add other firebase-admin-sdk fields as needed
   ```

5. **Run the application**
   ```bash
   python app.py
   ```
   Open [http://127.0.0.1:5000](http://127.0.0.1:5000) in your browser.

## 🤝 Contributing

Contributions are what make the open-source community such an amazing place to learn, inspire, and create. Any contributions you make are **greatly appreciated**.

1. Fork the Project
2. Create your Feature Branch (`git checkout -b feature/AmazingFeature`)
3. Commit your Changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the Branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## 📄 License

Distributed under the MIT License. See `LICENSE` for more information.

---

<p align="center">Made with ❤️ for financial freedom</p>
