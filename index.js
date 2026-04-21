const express = require('express');
const cors = require('cors');
const sqlite3 = require('sqlite3').verbose();
const jwt = require('jsonwebtoken');

const app = express();
const PORT = 5000;
const SECRET_KEY = 'super_secret_doctor_key'; // Ключ для підпису токенів

app.use(cors());
app.use(express.json());

// === 1. ПІДКЛЮЧЕННЯ ДО БАЗИ ДАНИХ ===
const db = new sqlite3.Database('./database.sqlite', (err) => {
    if (err) {
        console.error('Помилка підключення до БД:', err.message);
    } else {
        console.log('Успішно підключено до бази даних SQLite.');
        initDatabase();
    }
});

// Функція ініціалізації таблиць
function initDatabase() {
    db.serialize(() => {
        // Таблиця користувачів (id, ім'я, логін, пароль, роль)
        db.run(`CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            login TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            role TEXT NOT NULL
        )`);

        // Таблиця записів на прийом (пацієнт, лікар, дата)
        db.run(`CREATE TABLE IF NOT EXISTS appointments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            patient_name TEXT NOT NULL,
            doctor_name TEXT NOT NULL,
            date TEXT NOT NULL
        )`);

        // Створюємо тестового лікаря за замовчуванням
        // Логін: kovalenko, Пароль: admin
        db.run(`INSERT OR IGNORE INTO users (name, login, password, role) 
                VALUES ('Лікар Коваленко', 'kovalenko', 'admin', 'doctor')`);
        
        // Можеш додати ще одного лікаря для тесту
        db.run(`INSERT OR IGNORE INTO users (name, login, password, role) 
                VALUES ('Лікар Сидоренко', 'sydorenko', 'admin', 'doctor')`);
    });
}

// === 2. МАРШРУТИ АВТОРИЗАЦІЇ ===

// Реєстрація нового пацієнта
app.post('/api/register', (req, res) => {
    const { name, login, password } = req.body;
    db.run(`INSERT INTO users (name, login, password, role) VALUES (?, ?, ?, 'patient')`,
        [name, login, password],
        function(err) {
            if (err) return res.status(400).json({ error: 'Логін вже зайнятий!' });
            res.json({ message: 'Реєстрація успішна!', id: this.lastID });
        }
    );
});

// Вхід у систему (Логін)
app.post('/api/login', (req, res) => {
    const { login, password } = req.body;
    db.get(`SELECT * FROM users WHERE login = ? AND password = ?`, [login, password], (err, user) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!user) return res.status(401).json({ error: 'Невірний логін або пароль' });

        const token = jwt.sign({ id: user.id, role: user.role, name: user.name }, SECRET_KEY, { expiresIn: '2h' });
        res.json({ token, role: user.role, name: user.name });
    });
});

// === 3. МАРШРУТИ ДЛЯ ПАЦІЄНТА ===

// Отримати список усіх доступних лікарів
app.get('/api/doctors', (req, res) => {
    db.all("SELECT name FROM users WHERE role = 'doctor'", [], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ doctors: rows });
    });
});

// Записатися на прийом
app.post('/api/appointments', (req, res) => {
    const { patient_name, doctor_name, date } = req.body;
    db.run(`INSERT INTO appointments (patient_name, doctor_name, date) VALUES (?, ?, ?)`,
        [patient_name, doctor_name, date],
        function(err) {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ message: 'Запис успішно створено!', id: this.lastID });
        }
    );
});

// === 4. МАРШРУТИ ДЛЯ ЛІКАРЯ (АДМІН-ПАНЕЛЬ) ===

// Отримати список записів для конкретного лікаря
app.get('/api/appointments/doctor/:doctorName', (req, res) => {
    const doctorName = req.params.doctorName;
    db.all("SELECT * FROM appointments WHERE doctor_name = ?", [doctorName], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ appointments: rows });
    });
});

// === ЗАПУСК СЕРВЕРА ===
app.listen(PORT, () => {
    console.log(`Backend сервер працює на http://localhost:${PORT}`);
});