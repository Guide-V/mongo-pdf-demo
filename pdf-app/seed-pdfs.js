import { MongoClient, Binary } from 'mongodb';
import { performance } from 'perf_hooks';

const mongoUri = process.env.MONGO_URI || 'mongodb://localhost:27017';
const dbName = process.env.DB_NAME || 'pdf_db';

const TOTAL_FILES = 1000;
const BATCH_SIZE = 50; 
const FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

// Realistic loan application document types (English, Thai, and Mixed)
const documentTypes = [
    'Bank_Statement',
    'Proof_of_Employment',
    'W2_Tax_Return',
    'Proof_of_Assets',
    'Identity_Verification_Passport',
    'Utility_Bill_Proof_of_Address',
    'Credit_Report_Summary',
    'Recent_Pay_Stubs',
    'Mortgage_PreApproval_Letter',
    'Vehicle_Title_Collateral',
    // Thai and Mixed document names
    'สำเนาบัตรประชาชน',             // Copy of ID card
    'ทะเบียนบ้าน',                   // House registration
    'สลิปเงินเดือน_PaySlip',         // Payslip
    'รายการเดินบัญชี_Statement',    // Bank statement
    'หนังสือรับรองเงินเดือน'          // Salary certificate
];

async function seedDatabase() {
    const client = new MongoClient(mongoUri);

    try {
        await client.connect();
        console.log('Connected to MongoDB for Seeding.');
        
        const db = client.db(dbName);
        const collection = db.collection('documents');
        const countersCollection = db.collection('counters');

        // 1. Create a 10MB buffer
        const mockPdfBuffer = Buffer.alloc(FILE_SIZE_BYTES);
        
        // 2. Fill the buffer with padded text and numbers
        mockPdfBuffer.fill('CONFIDENTIAL_LOAN_DATA_1234567890_'); 
        
        // 3. Overwrite the beginning with a valid PDF header
        const pdfHeader = Buffer.from('%PDF-1.4\n%Mock Loan Document Data\n');
        pdfHeader.copy(mockPdfBuffer);

        const binaryData = new Binary(mockPdfBuffer);

        console.log(`Starting generation of ${TOTAL_FILES} loan documents (~10GB total)...`);
        const totalStart = performance.now();

        for (let i = 0; i < TOTAL_FILES; i += BATCH_SIZE) {
            const batchStart = performance.now();
            const docsToInsert = [];

            const counterResult = await countersCollection.findOneAndUpdate(
                { _id: 'pdfDocumentId' },
                { $inc: { sequence_value: BATCH_SIZE } },
                { returnDocument: 'after', upsert: true }
            );
            
            const endId = counterResult.sequence_value; 
            const startId = endId - BATCH_SIZE + 1;

            for (let j = 0; j < BATCH_SIZE; j++) {
                const currentDocId = (startId + j).toString();
                
                // Randomly assign one of the loan document types
                const randomDocType = documentTypes[Math.floor(Math.random() * documentTypes.length)];
                
                docsToInsert.push({
                    contentType: 'application/pdf',
                    data: binaryData, 
                    documentId: currentDocId,
                    fileName: `${randomDocType}_${currentDocId}.pdf`,
                    fileSize: FILE_SIZE_BYTES,
                    sessionId: 'loan-load-test'
                });
            }

            await collection.insertMany(docsToInsert);
            
            const batchEnd = performance.now();
            console.log(`Inserted batch ${i / BATCH_SIZE + 1} of ${TOTAL_FILES / BATCH_SIZE} (${BATCH_SIZE} files) in ${(batchEnd - batchStart).toFixed(2)}ms`);
        }

        const totalEnd = performance.now();
        console.log(`\n✅ Successfully inserted ${TOTAL_FILES} loan application files (~10GB) in ${((totalEnd - totalStart) / 1000).toFixed(2)} seconds!`);

    } catch (error) {
        console.error('Error during seeding:', error);
    } finally {
        await client.close();
    }
}

seedDatabase();