const express = require('express');
const cors = require('cors');
const multer = require('multer');
const XLSX = require('xlsx');
const path = require('path');
const fs = require('fs');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(__dirname)); // Serve HTML files

const DB_MASTER = path.join(__dirname, 'db_mon.xlsx');
const DB_INQ = path.join(__dirname, 'db_inquiry.xlsx');
const DB_SO = path.join(__dirname, 'db_sellout.xlsx');
let dbCache = {}; // in-memory cache

// Load DB initially
function loadDB() {
    if (fs.existsSync(DB_MASTER)) {
        const wb = XLSX.readFile(DB_MASTER, { cellDates: true });
        wb.SheetNames.forEach(sheet => {
            dbCache[sheet] = XLSX.utils.sheet_to_json(wb.Sheets[sheet], { defval: '' });
        });
    }
    if (fs.existsSync(DB_INQ)) {
        try {
            const wb = XLSX.readFile(DB_INQ, { cellDates: true });
            dbCache['inquiry'] = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
        } catch(e) {}
    }
    if (fs.existsSync(DB_SO)) {
        try {
            const wb = XLSX.readFile(DB_SO, { cellDates: true });
            dbCache['sellout'] = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
        } catch(e) {}
    }

    const requiredSheets = ['login', 'distributor', 'produk', 'salesman', 'customer', 'inquiry', 'sellout'];
    requiredSheets.forEach(s => {
        if (!dbCache[s]) dbCache[s] = [];
    });
    console.log('Databases loaded into memory.');
}

function saveMasterDB() {
    try {
        const wb = XLSX.utils.book_new();
        ['login', 'distributor', 'produk', 'salesman', 'customer'].forEach(sheet => {
            if (dbCache[sheet]) {
                const ws = XLSX.utils.json_to_sheet(dbCache[sheet]);
                XLSX.utils.book_append_sheet(wb, ws, sheet);
            }
        });
        XLSX.writeFile(wb, DB_MASTER);
    } catch (e) {
        console.error('Failed to save Master:', e.message);
    }
}

function saveInqSoDB(type) {
    try {
        const wb = XLSX.utils.book_new();
        // Remove empty values to dramatically reduce Excel file size
        const cleanData = (dbCache[type] || []).map(row => {
            const cleanRow = {};
            for (const key in row) {
                if (row[key] !== '' && row[key] !== null && row[key] !== undefined) {
                    cleanRow[key] = row[key];
                }
            }
            return cleanRow;
        });
        const ws = XLSX.utils.json_to_sheet(cleanData);
        XLSX.utils.book_append_sheet(wb, ws, type);
        XLSX.writeFile(wb, type === 'inquiry' ? DB_INQ : DB_SO, { compression: true });
        console.log(`Saved ${type} to file.`);
    } catch(e) {
        console.error(`Failed to save ${type}:`, e.message);
    }
}

loadDB();

// === AUTH ===
app.post('/api/login', (req, res) => {
    const { username, password } = req.body;
    const users = dbCache['login'] || [];
    const user = users.find(u => 
        String(u.username).trim().toLowerCase() === String(username).trim().toLowerCase() && 
        String(u.password) === String(password)
    );
    if (!user) return res.status(401).json({ error: 'Username atau password salah.' });
    if (String(user.status || '').toLowerCase() === 'pending') {
        return res.status(401).json({ error: 'Akun belum di-approve oleh Admin.' });
    }
    res.json({ id: user.id, username: user.username, nama: user.nama, level: user.level });
});

app.post('/api/register', (req, res) => {
    const { username, password, nama } = req.body;
    const users = dbCache['login'];
    if (users.find(u => String(u.username).toLowerCase() === String(username).toLowerCase())) {
        return res.status(400).json({ error: 'Username sudah terdaftar.' });
    }
    const newId = users.length > 0 ? Math.max(...users.map(u => parseInt(u.id)||0)) + 1 : 1;
    users.push({ id: newId, username, password, nama, level: 'User', status: 'Pending' });
    saveMasterDB();
    res.json({ message: 'Registrasi berhasil. Menunggu approval Admin.' });
});

// === MASTER DATA ===
app.get('/api/master/:sheet', (req, res) => {
    const { sheet } = req.params;
    if (!dbCache[sheet]) return res.json([]);
    res.json(dbCache[sheet]);
});

app.post('/api/master/:sheet', (req, res) => {
    const { sheet } = req.params;
    if (!dbCache[sheet]) dbCache[sheet] = [];
    dbCache[sheet].push(req.body);
    saveMasterDB();
    res.json(dbCache[sheet]);
});

app.put('/api/master/:sheet/:index', (req, res) => {
    const { sheet, index } = req.params;
    if (dbCache[sheet] && dbCache[sheet][index]) {
        dbCache[sheet][index] = { ...dbCache[sheet][index], ...req.body };
        saveMasterDB();
        res.json(dbCache[sheet]);
    } else {
        res.status(404).json({ error: 'Not found' });
    }
});

app.delete('/api/master/:sheet/:index', (req, res) => {
    const { sheet, index } = req.params;
    if (dbCache[sheet] && dbCache[sheet][index]) {
        dbCache[sheet].splice(index, 1);
        saveMasterDB();
        res.json(dbCache[sheet]);
    } else {
        res.status(404).json({ error: 'Not found' });
    }
});

app.post('/api/users/approve/:index', (req, res) => {
    const { index } = req.params;
    if (dbCache['login'] && dbCache['login'][index]) {
        dbCache['login'][index].status = 'Approved';
        saveMasterDB();
        res.json({ message: 'Approved' });
    } else {
        res.status(404).json({ error: 'Not found' });
    }
});

// === UPLOAD INQUIRY & SELLOUT ===
const upload = multer({ storage: multer.memoryStorage() });

app.post('/api/upload/:type', upload.single('file'), (req, res) => {
    const { type } = req.params; // 'inquiry' or 'sellout'
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    try {
        const wb = XLSX.read(req.file.buffer, { type: 'buffer' });
        
        // Find the sheet with the most rows by actually parsing them
        let bestRows = [];
        for (const s of wb.SheetNames) {
            const sheet = wb.Sheets[s];
            if (!sheet || !sheet['!ref']) continue;
            
            // Scan first 20 rows to find the actual header row
            let headerRowIndex = 0;
            const range = XLSX.utils.decode_range(sheet['!ref']);
            for (let R = range.s.r; R <= Math.min(range.s.r + 20, range.e.r); ++R) {
                let rowHasHeaders = false;
                for (let C = range.s.c; C <= range.e.c; ++C) {
                    const cellAddress = {c:C, r:R};
                    const cellRef = XLSX.utils.encode_cell(cellAddress);
                    const cell = sheet[cellRef];
                    if (cell && cell.v) {
                        const val = String(cell.v).toUpperCase();
                        if (val.includes('BRANCH') || val.includes('GROSS') || val.includes('NETT') || val.includes('SALES NAME') || val.includes('ORD DATE') || val.includes('INV DATE')) {
                            rowHasHeaders = true;
                            break;
                        }
                    }
                }
                if (rowHasHeaders) {
                    headerRowIndex = R;
                    break;
                }
            }

            const parsed = XLSX.utils.sheet_to_json(sheet, { range: headerRowIndex, defval: '' });
            if (parsed.length > bestRows.length) {
                bestRows = parsed;
            }
        }
        
        const rows = bestRows;
        
        // Insert into database under the specified sheet ('inquiry' or 'sellout')
        dbCache[type] = rows;
        saveInqSoDB(type);
        
        const preview = rows.slice(0, 100);
        res.json({ message: 'Upload berhasil. Data dimasukkan ke sheet ' + type, count: rows.length, preview });
    } catch (e) {
        console.error("Upload error:", e);
        res.status(500).json({ error: e.message });
    }
});

// === RAW DATA FOR MONITORING PAGES ===
app.get('/api/raw/:type/meta', (req, res) => {
    const { type } = req.params;
    if (type !== 'inquiry' && type !== 'sellout') return res.status(400).json({ error: 'Invalid type' });
    const data = dbCache[type] || [];
    if (data.length === 0) return res.status(404).json({ error: 'No data' });
    res.json({ filename: `${type}.xlsx`, count: data.length, importedAt: new Date().toISOString() });
});
app.get('/api/raw/:type', (req, res) => {
    const { type } = req.params;
    if (type !== 'inquiry' && type !== 'sellout') return res.status(400).json({ error: 'Invalid type' });
    let data = dbCache[type] || [];
    if (req.query.limit) {
        data = data.slice(0, parseInt(req.query.limit, 10));
    }
    res.json(data);
});

app.delete('/api/raw/:type', (req, res) => {
    const { type } = req.params;
    if (type !== 'inquiry' && type !== 'sellout') return res.status(400).json({ error: 'Invalid type' });
    dbCache[type] = [];
    saveInqSoDB(type);
    res.json({ message: `Data ${type} berhasil dihapus.` });
});

// === DASHBOARD DATA ===
app.get('/api/dashboard', (req, res) => {
    const { start, end, asm, spv } = req.query;
    let inq = dbCache['inquiry'] || [];
    let so = dbCache['sellout'] || [];
    const salesmanMaster = dbCache['salesman'] || [];

    // Map sales code to ASM and SPV
    const salesMap = {};
    salesmanMaster.forEach(s => {
        salesMap[String(s.kode_se).trim()] = {
            asm_code: s.kd_asm, asm_name: s.name_asm,
            spv_code: s.kd_spv, spv_name: s.name_spv
        };
    });

function parseRawDate(d) {
    if (!d) return NaN;
    if (d instanceof Date) return d.getTime();
    if (typeof d === 'number') return new Date(Math.round((d - 25569) * 86400 * 1000)).getTime();
    if (typeof d === 'string') {
        d = d.trim();
        const parts = d.split(/[\/\-]/);
        if (parts.length === 3) {
            if (parts[0].length <= 2 && parts[2].length === 4) {
                return new Date(`${parts[2]}-${parts[1].padStart(2,'0')}-${parts[0].padStart(2,'0')}T00:00:00`).getTime();
            }
        }
        return new Date(d).getTime();
    }
    return NaN;
}

function findDateColumn(row) {
    let keys = Object.keys(row);
    let ordKey = keys.find(k => k.trim().toUpperCase() === 'ORD DATE');
    if (ordKey) return ordKey;
    let invKey = keys.find(k => k.trim().toUpperCase() === 'INV DATE' || k.trim().toUpperCase() === 'INVOICE DATE');
    if (invKey) return invKey;
    let ordContains = keys.find(k => k.toLowerCase().includes('ord date'));
    if (ordContains) return ordContains;
    for(let k of keys) {
        if(k.toLowerCase().includes('date') || k.toLowerCase().includes('tanggal')) return k;
    }
    return null;
}

    // Filtering function
    const applyFilters = (data) => {
        return data.filter(row => {
            // 1. Date Filter
            if (start || end) {
                const dKey = findDateColumn(row);
                if (dKey) {
                    let t = parseRawDate(row[dKey]);
                    if (!isNaN(t)) {
                        if (start && t < new Date(start).setHours(0,0,0,0)) return false;
                        if (end && t > new Date(end).setHours(23,59,59,999)) return false;
                    }
                }
            }

            // 2. ASM / SPV Filter
            const sCode = String(row['SALES CODE'] || '').trim();
            const sInfo = salesMap[sCode];
            if (asm && (!sInfo || String(sInfo.asm_name) !== String(asm))) return false;
            if (spv && (!sInfo || String(sInfo.spv_name) !== String(spv))) return false;

            return true;
        });
    };

    inq = applyFilters(inq);
    so = applyFilters(so);

    // --- AGGREGATION ON SERVER TO SAVE BANDWIDTH ---
    const aggregateByField = (data, field, valueField) => {
        const result = {};
        data.forEach(row => {
            const key = row[field] || 'Unknown';
            if (!result[key]) result[key] = { label: key, value: 0, count: 0 };
            const val = parseFloat(row[valueField] || 0);
            if (!isNaN(val)) { result[key].value += val; result[key].count++; }
        });
        return Object.values(result).sort((a, b) => b.value - a.value);
    };

    const sumField = (data, field) => data.reduce((acc, row) => acc + (parseFloat(row[field] || 0) || 0), 0);
    const calculateKarton = (selloutData) => selloutData.reduce((acc, row) => {
        let ktn = parseFloat(row['KTN'] || row['KARTON'] || row['CARTON'] || 0);
        if (isNaN(ktn) || ktn === 0) {
            const qty = parseFloat(row['QTY'] || row['QTY3 (PCS)'] || row['QTY1 (CAR)'] || 0);
            const isi = parseFloat(row['ISI'] || 1);
            ktn = isi > 0 ? qty / isi : 0;
        }
        return acc + (isNaN(ktn) ? 0 : ktn);
    }, 0);

    const kpi = {
        inquiryTotal: sumField(inq, 'GROSS'),
        selloutTotal: sumField(so, 'NETT AMOUNT'),
        kartonTotal: calculateKarton(so),
        salesmanCount: new Set([...inq.map(r=>r['SALES CODE']), ...so.map(r=>r['SALES CODE'])].filter(Boolean)).size,
        distributorCount: new Set([...inq.map(r=>r['BRANCH CODE']), ...so.map(r=>r['BRANCH CODE'])].filter(Boolean)).size,
    };

    const distAggInq = aggregateByField(inq, 'BRANCH NAME', 'GROSS');
    const distAggSo = aggregateByField(so, 'BRANCH NAME', 'NETT AMOUNT');
    const entityAggInq = aggregateByField(inq, 'ENTITY NAME', 'GROSS');
    const entityAggSo = aggregateByField(so, 'ENTITY NAME', 'NETT AMOUNT');
    
    const prodAggSo = aggregateByField(so, 'PRD NAME', 'NETT AMOUNT');
    const salesAggInq = aggregateByField(inq, 'SALES NAME', 'GROSS');
    const salesAggSo = aggregateByField(so, 'SALES NAME', 'NETT AMOUNT');

    res.json({
        inquiryCount: inq.length,
        selloutCount: so.length,
        kpi,
        aggregates: {
            dist: { inq: distAggInq, so: distAggSo },
            entity: { inq: entityAggInq, so: entityAggSo },
            produkSo: prodAggSo,
            salesInq: salesAggInq,
            salesSo: salesAggSo
        }
    });
});

app.get('/api/dashboard/filters', (req, res) => {
    const salesmanMaster = dbCache['salesman'] || [];
    const asms = {};
    const spvs = {};
    salesmanMaster.forEach(s => {
        if (s.name_asm) {
            if (!asms[s.name_asm]) asms[s.name_asm] = new Set();
            if (s.name_spv) asms[s.name_asm].add(s.name_spv);
        }
        if (s.name_spv) {
            if (!spvs[s.name_spv]) spvs[s.name_spv] = new Set();
            if (s.nama_se) spvs[s.name_spv].add(s.nama_se);
        }
    });

    const asmList = Object.keys(asms).map(k => ({ name: k, spvs: Array.from(asms[k]) }));
    const spvList = Object.keys(spvs).map(k => ({ name: k, salesmen: Array.from(spvs[k]) }));
    
    res.json({ asms: asmList, spvs: spvList });
});

const PORT = 3000;
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
