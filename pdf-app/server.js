import express from 'express';
import { MongoClient, Binary } from 'mongodb';
import multer from 'multer';
import { performance } from 'perf_hooks';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const port = 3000;

app.use(express.static('public'));
app.use(express.json());

const upload = multer({ storage: multer.memoryStorage() });

const mongoUri = process.env.MONGO_URI || 'mongodb://localhost:27017';
const dbName = process.env.DB_NAME || 'pdf_db';
let db, collection, countersCollection;

async function initDB() {
    const client = new MongoClient(mongoUri);
    await client.connect();
    console.log('Connected to MongoDB Atlas-Local');
    
    db = client.db(dbName);
    collection = db.collection('documents');
    countersCollection = db.collection('counters'); // New counters collection

    const indexStart = performance.now();
    await collection.createIndex({ documentId: 1 });
    const indexEnd = performance.now();
    console.log(`Index on 'documentId' verified/created in ${(indexEnd - indexStart).toFixed(2)}ms`);
}
initDB().catch(console.error);

// Helper function for Auto-Increment
async function getNextSequenceValue(sequenceName) {
    const result = await countersCollection.findOneAndUpdate(
        { _id: sequenceName },
        { $inc: { sequence_value: 1 } },
        { returnDocument: 'after', upsert: true }
    );
    // Return as a string, e.g., '1', '2', '3'
    return result.sequence_value.toString();
}

// -----------------------------------------
// ROUTE: UPLOAD PDF (Auto-Increment ID)
// -----------------------------------------
app.post('/api/upload', upload.single('pdfFile'), async (req, res) => {
    try {
        const { sessionId } = req.body;
        const file = req.file;

        if (!file) return res.status(400).json({ error: 'Missing file' });

        // 1. Generate Auto-Incrementing ID
        const autoDocId = await getNextSequenceValue('pdfDocumentId');

        const docToInsert = {
            contentType: file.mimetype,
            data: new Binary(file.buffer),
            documentId: autoDocId, // Assigned automatically
            fileName: file.originalname,
            fileSize: file.size,
            sessionId: sessionId || 'unknown'
        };

        const start = performance.now();
        const result = await collection.insertOne(docToInsert);
        const end = performance.now();

        res.json({
            success: true,
            message: 'File uploaded successfully',
            metrics: {
                operation: 'INSERT',
                latencyMs: `${(end - start).toFixed(2)} ms`,
                documentId: autoDocId,
                fileSizeBytes: file.size,
                insertedId: result.insertedId
            }
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// -----------------------------------------
// ROUTE: ATLAS SEARCH (Fuzzy Autocomplete)
// -----------------------------------------
app.get('/api/search', async (req, res) => {
    try {
        const { q } = req.query;

        if (!q || q.length < 2) {
            return res.json({ success: true, results: [] });
        }

        const start = performance.now();
        
        const results = await collection.aggregate([
            {
                $search: {
                    index: "fileName_autocomplete",
                    autocomplete: {
                        query: q,
                        path: "fileName",
                        fuzzy: {
                            maxEdits: 1, // Allows for 1 typo
                            prefixLength: 1 // First character must match
                        }
                    }
                }
            },
            { $limit: 10 }, // Limit results for autocomplete
            { 
                $project: { 
                    _id: 0, 
                    documentId: 1, 
                    fileName: 1, 
                    fileSize: 1,
                    score: { $meta: "searchScore" } // Include relevancy score
                } 
            }
        ]).toArray();

        const end = performance.now();

        res.json({
            success: true,
            latencyMs: `${(end - start).toFixed(2)} ms`,
            results: results
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// -----------------------------------------
// ROUTE: SEARCH / RETRIEVE / RECONSTRUCT
// -----------------------------------------
app.get('/api/documents/:documentId', async (req, res) => {
    try {
        const { documentId } = req.params;
        const { download } = req.query; // Check for our toggle

        const start = performance.now();
        const doc = await collection.findOne({ documentId: documentId });
        const end = performance.now();

        if (!doc) return res.status(404).json({ error: 'Document not found' });

        // If toggle is true, reconstruct and send the file
        if (download === 'true') {
            res.setHeader('Content-Type', doc.contentType);
            res.setHeader('Content-Disposition', `attachment; filename="reconstructed_${doc.fileName}"`);
            // Send the raw buffer back
            return res.send(doc.data.read(0, doc.data.length())); 
        }

        // Otherwise, return JSON metrics
        res.json({
            success: true,
            metrics: {
                operation: 'FETCH (Indexed)',
                dbLatencyMs: `${(end - start).toFixed(2)} ms`,
                documentId: doc.documentId,
                fileName: doc.fileName,
                fileSizeBytes: doc.fileSize
            }
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.listen(port, () => {
    console.log(`App running at http://localhost:${port}`);
});