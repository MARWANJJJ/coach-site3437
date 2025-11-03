// backend.js - Disha_fit API Server - محدث للـ Vercel

const express = require('express');
const path = require('path');
const { Pool } = require('pg');
const cors = require('cors');
const dotenv = require('dotenv');

dotenv.config();

const app = express();

// زيادة حد البيانات المرسلة (للصور بـ Base64)
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// تفعيل CORS بشكل صحيح
app.use(cors({
  origin: process.env.ALLOWED_ORIGINS?.split(',') || '*',
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

// تقديم الملفات الثابتة من مجلد public
app.use(express.static(path.join(__dirname, 'public')));

// تقديم ملفات HTML الرئيسية
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

// اتصال قاعدة البيانات من ملف .env
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false
  }
});

let adminPassword = process.env.ADMIN_PASSWORD || 'Disha_2025';

async function loadAdminPassword() {
  try {
    const result = await pool.query(
      "SELECT value FROM admin_settings WHERE key = 'admin_password'"
    );
    if (result.rows.length > 0) {
      adminPassword = result.rows[0].value;
      console.log('✅ تم تحميل كلمة المرور من قاعدة البيانات');
    }
  } catch (error) {
    console.log('ملاحظة: كلمة المرور ستستخدم الافتراضية');
  }
}

async function initializeDB() {
  try {
    // تحقق من اتصال قاعدة البيانات أولاً
    await pool.query('SELECT 1');
    console.log('✅ Database connection successful');

    // إنشء جدول الطلبات
    await pool.query(`
      CREATE TABLE IF NOT EXISTS orders (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        phone VARCHAR(20) NOT NULL UNIQUE,
        email VARCHAR(255),
        package VARCHAR(255) NOT NULL,
        price DECIMAL(10, 2) NOT NULL,
        goal VARCHAR(255),
        weight DECIMAL(5, 2),
        height INT,
        work_nature TEXT,
        training_days VARCHAR(50),
        medical_conditions TEXT,
        status VARCHAR(50) DEFAULT 'pending',
        image_body TEXT,
        image_payment TEXT,
        inbody_image TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // إنشء جدول إعدادات الأدمن
    await pool.query(`
      CREATE TABLE IF NOT EXISTS admin_settings (
        id SERIAL PRIMARY KEY,
        key VARCHAR(100) UNIQUE NOT NULL,
        value TEXT NOT NULL,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    console.log('✅ Database initialized successfully');
    await loadAdminPassword();
  } catch (error) {
    console.error('❌ Database initialization error:', error);
  }
}

// ========== ORDERS API ==========

app.get('/api/orders', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM orders ORDER BY created_at DESC'
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching orders:', error);
    res.status(500).json({ error: 'Failed to fetch orders' });
  }
});

app.get('/api/orders/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(
      'SELECT * FROM orders WHERE id = $1',
      [id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Order not found' });
    }
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error fetching order:', error);
    res.status(500).json({ error: 'Failed to fetch order' });
  }
});

app.post('/api/orders', async (req, res) => {
  try {
    const {
      name,
      phone,
      email,
      package: pkg,
      price,
      goal,
      weight,
      height,
      work_nature,
      training_days,
      medical_conditions,
      image_body,
      image_payment,
      inbody_image
    } = req.body;

    if (!name || !phone || !pkg || !price || !work_nature || !training_days) {
      return res.status(400).json({ 
        error: 'Missing required fields: name, phone, package, price, work_nature, training_days' 
      });
    }

    if (typeof name !== 'string' || typeof phone !== 'string') {
      return res.status(400).json({ error: 'Invalid data types' });
    }

    const result = await pool.query(
      `INSERT INTO orders (
        name, phone, email, package, price, goal, weight, height, 
        work_nature, training_days, medical_conditions, 
        image_body, image_payment, inbody_image, status
      )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, 'pending')
       RETURNING *`,
      [
        name.trim(),
        phone.trim(),
        email?.trim() || null,
        pkg.trim(),
        parseFloat(price),
        goal?.trim() || null,
        weight ? parseFloat(weight) : null,
        height ? parseInt(height) : null,
        work_nature?.trim() || null,
        training_days?.trim() || null,
        medical_conditions?.trim() || null,
        image_body || null,
        image_payment || null,
        inbody_image || null
      ]
    );

    console.log('✅ Order created:', {
      id: result.rows[0].id,
      name: result.rows[0].name,
      phone: result.rows[0].phone,
      package: result.rows[0].package
    });

    res.status(201).json({
      success: true,
      message: 'Order created successfully',
      order: result.rows[0]
    });
  } catch (error) {
    console.error('Error creating order:', error);
    
    if (error.code === '23505') {
      return res.status(400).json({ error: 'هذا الرقم مسجل بالفعل!' });
    }
    
    res.status(500).json({ error: 'Failed to create order', details: error.message });
  }
});

app.put('/api/orders/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const {
      status,
      name,
      phone,
      email,
      package: pkg,
      price,
      goal,
      weight,
      height,
      work_nature,
      training_days,
      medical_conditions
    } = req.body;

    if (!name || !phone || !pkg || !price) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const result = await pool.query(
      `UPDATE orders 
       SET name = $1, phone = $2, email = $3, package = $4, price = $5, 
           goal = $6, weight = $7, height = $8, work_nature = $9,
           training_days = $10, medical_conditions = $11, status = $12, 
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $13
       RETURNING *`,
      [
        name,
        phone,
        email || null,
        pkg,
        price,
        goal || null,
        weight || null,
        height || null,
        work_nature || null,
        training_days || null,
        medical_conditions || null,
        status || 'pending',
        id
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Order not found' });
    }

    console.log('✅ Order updated:', id);
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error updating order:', error);
    res.status(500).json({ error: 'Failed to update order' });
  }
});

app.delete('/api/orders/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query(
      'DELETE FROM orders WHERE id = $1 RETURNING *',
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Order not found' });
    }

    console.log('✅ Order deleted:', id);
    res.json({ 
      success: true,
      message: 'Order deleted successfully', 
      order: result.rows[0] 
    });
  } catch (error) {
    console.error('Error deleting order:', error);
    res.status(500).json({ error: 'Failed to delete order' });
  }
});

app.patch('/api/orders/:id/status', async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const validStatuses = ['pending', 'processing', 'completed', 'cancelled'];
    
    if (!status || !validStatuses.includes(status)) {
      return res.status(400).json({ 
        error: `Status must be one of: ${validStatuses.join(', ')}` 
      });
    }

    const result = await pool.query(
      `UPDATE orders 
       SET status = $1, updated_at = CURRENT_TIMESTAMP
       WHERE id = $2
       RETURNING *`,
      [status, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Order not found' });
    }

    console.log('✅ Order status updated:', { id, status });
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error updating status:', error);
    res.status(500).json({ error: 'Failed to update status' });
  }
});

app.get('/api/orders/search/:query', async (req, res) => {
  try {
    const { query } = req.params;
    const searchTerm = `%${query}%`;

    const result = await pool.query(
      `SELECT * FROM orders 
       WHERE name ILIKE $1 OR phone ILIKE $1 OR email ILIKE $1 OR goal ILIKE $1
       ORDER BY created_at DESC`,
      [searchTerm]
    );

    res.json(result.rows);
  } catch (error) {
    console.error('Error searching orders:', error);
    res.status(500).json({ error: 'Failed to search orders' });
  }
});

app.get('/api/orders/by-status/:status', async (req, res) => {
  try {
    const { status } = req.params;
    const validStatuses = ['pending', 'processing', 'completed', 'cancelled'];
    
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }

    const result = await pool.query(
      'SELECT * FROM orders WHERE status = $1 ORDER BY created_at DESC',
      [status]
    );

    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching orders by status:', error);
    res.status(500).json({ error: 'Failed to fetch orders' });
  }
});

app.get('/api/stats', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT 
        COUNT(*)::int as total,
        COUNT(CASE WHEN status = 'pending' THEN 1 END)::int as pending,
        COUNT(CASE WHEN status = 'processing' THEN 1 END)::int as processing,
        COUNT(CASE WHEN status = 'completed' THEN 1 END)::int as completed,
        COUNT(CASE WHEN status = 'cancelled' THEN 1 END)::int as cancelled,
        COALESCE(SUM(CASE WHEN status = 'processing' THEN price ELSE 0 END), 0)::float as active_revenue,
        COALESCE(SUM(CASE WHEN status = 'completed' THEN price ELSE 0 END), 0)::float as completed_revenue,
        COALESCE(SUM(price), 0)::float as total_revenue
      FROM orders
    `);
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error fetching stats:', error);
    res.status(500).json({ error: 'Failed to fetch stats' });
  }
});

app.get('/api/stats/packages', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT 
        package,
        COUNT(*)::int as count,
        COALESCE(SUM(price), 0)::float as total_revenue,
        ROUND(AVG(price)::numeric, 2)::float as avg_price
      FROM orders
      GROUP BY package
      ORDER BY count DESC
    `);
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching package stats:', error);
    res.status(500).json({ error: 'Failed to fetch package stats' });
  }
});

// ========== AUTH API ==========

app.post('/api/auth/verify', async (req, res) => {
  try {
    const { password } = req.body;
    
    if (!password) {
      return res.status(400).json({ error: 'Password required' });
    }

    if (password === adminPassword) {
      res.json({ valid: true, message: 'Password is correct' });
    } else {
      res.status(401).json({ valid: false, message: 'Invalid password' });
    }
  } catch (error) {
    console.error('Error verifying password:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/auth/change-password', async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Both passwords required' });
    }

    if (currentPassword !== adminPassword) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    adminPassword = newPassword;

    try {
      await pool.query(
        `INSERT INTO admin_settings (key, value) VALUES ('admin_password', $1)
         ON CONFLICT (key) DO UPDATE SET value = $1, updated_at = CURRENT_TIMESTAMP`,
        [newPassword]
      );
      console.log('✅ كلمة المرور تم تحديثها وحفظها في قاعدة البيانات');
      res.json({ success: true, message: 'Password changed successfully' });
    } catch (dbError) {
      console.error('❌ خطأ في حفظ كلمة المرور:', dbError);
      return res.status(500).json({ error: 'Failed to save password to database' });
    }
  } catch (error) {
    console.error('Error changing password:', error);
    res.status(500).json({ error: 'Failed to change password' });
  }
});

// ========== HEALTH CHECK ==========

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ 
      status: 'OK', 
      message: 'Server is running',
      environment: process.env.NODE_ENV || 'development',
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({ 
      status: 'ERROR', 
      message: 'Database connection failed',
      error: error.message
    });
  }
});

// ========== ERROR HANDLING ==========

app.use((err, req, res, next) => {
  console.error('❌ Unhandled error:', err);
  res.status(500).json({ 
    error: 'Internal server error',
    message: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
});

app.use((req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

// ========== START SERVER ==========

const PORT = process.env.PORT || 3000;
const NODE_ENV = process.env.NODE_ENV || 'development';

initializeDB().then(() => {
  app.listen(PORT, () => {
    console.log(`
    ╔════════════════════════════════════════╗
    ║       🚀 Disha Fit API Server 🚀      ║
    ╠════════════════════════════════════════╣
    ║ 📊 Port: ${PORT}
    ║ 📝 Environment: ${NODE_ENV}
    ║ 🔐 Admin Password: ${adminPassword}
    ║ ✅ Ready to accept requests
    ╚════════════════════════════════════════╝
    `);
  });
}).catch(error => {
  console.error('❌ Failed to start server:', error);
  process.exit(1);
});