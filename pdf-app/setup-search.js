import { MongoClient } from 'mongodb';

const mongoUri = process.env.MONGO_URI || 'mongodb://localhost:27017';
const dbName = process.env.DB_NAME || 'pdf_db';

async function setupSearchIndex() {
    const client = new MongoClient(mongoUri);
    try {
        await client.connect();
        console.log('Connected to MongoDB.');

        const collection = client.db(dbName).collection('documents');

        const searchIndexDefinition = {
            name: "fileName_autocomplete",
            definition: {
                mappings: {
                    dynamic: false,
                    fields: {
                        fileName: {
                            type: "autocomplete",
                            tokenization: "edgeGram",
                            minGrams: 2,
                            maxGrams: 20,
                            foldDiacritics: true
                        }
                    }
                }
            }
        };

        console.log('Creating Atlas Search index...');
        // createSearchIndex is available in modern MongoDB Node drivers
        await collection.createSearchIndex(searchIndexDefinition);
        
        console.log('Search index "fileName_autocomplete" created successfully!');
        console.log('Note: Atlas Search indexes may take a few moments to build fully.');
    } catch (error) {
        console.error('Error creating search index:', error);
    } finally {
        await client.close();
    }
}

setupSearchIndex();