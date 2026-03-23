const express = require('express');
const mysql = require('mysql2/promise');
const path = require('path');
const fs = require('fs');
const EventEmitter = require('events');

const app = express();
const PORT = 3000;

// Custom EventEmitter for user operations
class UserEventEmitter extends EventEmitter {}
const userEmitter = new UserEventEmitter();

// Event listeners for user operations
userEmitter.on('userCreated', (email, name) => {
    console.log(`EVENT: User created - ${name} (${email})`);
});

userEmitter.on('userUpdated', (email, name) => {
    console.log(`EVENT: User updated - ${name} (${email})`);
});

userEmitter.on('userDeleted', (email) => {
    console.log(`EVENT: User deleted - ${email}`);
});

userEmitter.on('error', (message) => {
    console.log(`EVENT: Error - ${message}`);
});

// Middleware
app.use(express.json());
app.use(express.static(__dirname));

// MySQL connection pool
const pool = mysql.createPool({
    host: 'localhost',
    user: 'root',
    password: '----------',
    database: 'pinnacle',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

// Serve the main HTML file at root
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'thepinnacle-angular.html'));
});

app.get('/users', async (req, res) => {
    try {
        console.log('GET /users - Attempting database query...');
        const connection = await pool.getConnection();
        console.log('GET /users - Connection obtained');
        
        const [users] = await connection.query('SELECT * FROM users');
        console.log('GET /users - Query successful, users count:', users.length);
        
        // Parse preferences - handle both JSON and comma-separated formats
        const formattedUsers = users.map(user => {
            let preferences = [];
            if (user.preferences) {
                if (Array.isArray(user.preferences)) {
                    // If it's already an array (from database), use it directly
                    preferences = user.preferences;
                } else if (typeof user.preferences === 'string') {
                    try {
                        // Try to parse as JSON string first
                        preferences = JSON.parse(user.preferences);
                    } catch (e) {
                        // If that fails, split by comma
                        preferences = user.preferences.split(',').map(p => p.trim()).filter(p => p);
                    }
                }
            }
            return {
                ...user,
                preferences: preferences
            };
        });
        
        connection.release();
        console.log('GET /users - Returning users from database');
        res.json({ users: formattedUsers });
    } catch (err) {
        console.error('GET /users - Database error occurred:', err.message);
        console.error('Full error:', err);
        // Fallback to JSON file if database fails
        try {
            console.log('GET /users - Falling back to JSON file');
            const jsonData = fs.readFileSync('./users.json', 'utf8');
            const parsedData = JSON.parse(jsonData);
            console.log('GET /users - Returning users from JSON file:', parsedData.users.length);
            res.json(parsedData);
        } catch (jsonErr) {
            console.error('GET /users - Error reading users.json:', jsonErr);
            res.status(500).json({ error: "Error fetching users" });
        }
    }
});


app.post('/api/users', async (req, res) => {
    try {
        const connection = await pool.getConnection();
        
        // Check if email already exists
        const [existing] = await connection.query('SELECT * FROM users WHERE email = ?', [req.body.email]);
        if (existing.length > 0) {
            connection.release();
            return res.status(400).json({ error: "Email already exists" });
        }

        // Insert new user
        await connection.query(
            'INSERT INTO users (email, name, age, gender, preferences, comments, guardian) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [
                req.body.email,
                req.body.name,
                req.body.age,
                req.body.gender,
                JSON.stringify(req.body.preferences || []),
                req.body.comments || '',
                req.body.guardian || false
            ]
        );
        
        connection.release();
        userEmitter.emit('userCreated', req.body.email, req.body.name);
        res.json({ message: "User added successfully" });
    } catch (err) {
        console.error('Database error:', err);
        // Fallback to JSON file
        try {
            const jsonData = fs.readFileSync('./users.json', 'utf8');
            const usersData = JSON.parse(jsonData);
            
            // Check if email already exists in JSON
            if (usersData.users.some(u => u.email.toLowerCase() === req.body.email.toLowerCase())) {
                return res.status(400).json({ error: "Email already exists" });
            }
            
            // Add new user to JSON
            const newUser = {
                id: req.body.id || Date.now(),
                email: req.body.email,
                name: req.body.name,
                age: req.body.age,
                gender: req.body.gender,
                preferences: req.body.preferences || [],
                comments: req.body.comments || '',
                guardian: req.body.guardian || false
            };
            
            usersData.users.push(newUser);
            fs.writeFileSync('./users.json', JSON.stringify(usersData, null, 2));
            userEmitter.emit('userCreated', req.body.email, req.body.name);
            res.json({ message: "User added successfully" });
        } catch (jsonErr) {
            console.error('Error with JSON fallback:', jsonErr);
            res.status(500).json({ error: "Error adding user" });
        }
    }
});


app.put('/api/users/:email', async (req, res) => {
    try {
        const connection = await pool.getConnection();
        const decodedEmail = decodeURIComponent(req.params.email);

        // Check if user exists
        const [existing] = await connection.query('SELECT * FROM users WHERE email = ?', [decodedEmail]);
        if (existing.length === 0) {
            connection.release();
            return res.status(404).json({ error: "User not found" });
        }

        // Update user
        await connection.query(
            'UPDATE users SET name = ?, age = ?, gender = ?, preferences = ?, comments = ?, guardian = ? WHERE email = ?',
            [
                req.body.name,
                req.body.age,
                req.body.gender,
                JSON.stringify(req.body.preferences || []),
                req.body.comments || '',
                req.body.guardian || false,
                decodedEmail
            ]
        );

        connection.release();
        userEmitter.emit('userUpdated', decodedEmail, req.body.name);
        res.json({ message: "User updated successfully" });
    } catch (err) {
        console.error('Database error:', err);
        // Fallback to JSON file
        try {
            const jsonData = fs.readFileSync('./users.json', 'utf8');
            const usersData = JSON.parse(jsonData);
            const decodedEmail = decodeURIComponent(req.params.email);
            
            const userIndex = usersData.users.findIndex(u => u.email.toLowerCase() === decodedEmail.toLowerCase());
            if (userIndex === -1) {
                return res.status(404).json({ error: "User not found" });
            }
            
            // Update user in JSON
            usersData.users[userIndex] = {
                ...usersData.users[userIndex],
                name: req.body.name,
                age: req.body.age,
                gender: req.body.gender,
                preferences: req.body.preferences || [],
                comments: req.body.comments || '',
                guardian: req.body.guardian || false
            };
            
            fs.writeFileSync('./users.json', JSON.stringify(usersData, null, 2));
            userEmitter.emit('userUpdated', decodedEmail, req.body.name);
            res.json({ message: "User updated successfully" });
        } catch (jsonErr) {
            console.error('Error with JSON fallback:', jsonErr);
            res.status(500).json({ error: "Error updating user" });
        }
    }
});


app.delete('/api/users/:email', async (req, res) => {
    try {
        const connection = await pool.getConnection();
        const decodedEmail = decodeURIComponent(req.params.email);

        // Delete user
        const result = await connection.query('DELETE FROM users WHERE email = ?', [decodedEmail]);
        
        connection.release();
        
        if (result[0].affectedRows === 0) {
            return res.status(404).json({ error: "User not found" });
        }

        userEmitter.emit('userDeleted', decodedEmail);
        res.json({ message: "User deleted successfully" });
    } catch (err) {
        console.error('Database error:', err);
        // Fallback to JSON file
        try {
            const jsonData = fs.readFileSync('./users.json', 'utf8');
            const usersData = JSON.parse(jsonData);
            const decodedEmail = decodeURIComponent(req.params.email);
            
            const userIndex = usersData.users.findIndex(u => u.email.toLowerCase() === decodedEmail.toLowerCase());
            if (userIndex === -1) {
                return res.status(404).json({ error: "User not found" });
            }
            
            // Remove user from JSON
            usersData.users.splice(userIndex, 1);
            fs.writeFileSync('./users.json', JSON.stringify(usersData, null, 2));
            userEmitter.emit('userDeleted', decodedEmail);
            res.json({ message: "User deleted successfully" });
        } catch (jsonErr) {
            console.error('Error with JSON fallback:', jsonErr);
            res.status(500).json({ error: "Error deleting user" });
        }
    }
});

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});

// Graceful shutdown
process.on('SIGINT', async () => {
    console.log('Shutting down gracefully...');
    await pool.end();
    process.exit(0);
});
