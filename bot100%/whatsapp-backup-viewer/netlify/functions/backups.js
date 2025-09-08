const { MongoClient, ObjectId } = require('mongodb');

// Função para validar token (simulada)
function validateToken(token) {
    return token && token.length > 0;
}

// Configuração do MongoDB
let cachedDb = null;

async function connectToDatabase() {
    if (cachedDb) {
        return cachedDb;
    }

    const MONGODB_URI = process.env.MONGODB_URI;
    
    if (!MONGODB_URI || MONGODB_URI === 'mongodb+srv://username:password@cluster.mongodb.net/database?retryWrites=true&w=majority') {
        return null; // Modo de desenvolvimento
    }

    try {
        const client = new MongoClient(MONGODB_URI);
        await client.connect();
        cachedDb = client.db();
        return cachedDb;
    } catch (error) {
        console.error('Erro ao conectar ao MongoDB:', error);
        return null;
    }
}

exports.handler = async (event, context) => {
    // Configurar CORS
    const headers = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Access-Control-Allow-Methods': 'GET, DELETE, OPTIONS',
    };

    // Responder a requisições OPTIONS (preflight)
    if (event.httpMethod === 'OPTIONS') {
        return {
            statusCode: 200,
            headers,
            body: '',
        };
    }

    try {
        if (event.httpMethod === 'GET') {
            // Buscar backups
            const token = event.queryStringParameters?.token;

            if (!validateToken(token)) {
                return {
                    statusCode: 401,
                    headers,
                    body: JSON.stringify({ error: 'Token inválido' }),
                };
            }

            const db = await connectToDatabase();

            if (!db) {
                // Dados de exemplo para desenvolvimento
                const sampleBackups = [
                    {
                        '_id': '507f1f77bcf86cd799439011',
                        'type': 'CL',
                        'timestamp': '2024-01-15T10:30:00Z',
                        'channelId': '123456789',
                        'deletedCount': 25,
                        'messages': [
                            {'id': '1', 'content': 'Olá, como vai?', 'author': 'Usuário1', 'timestamp': 1642248600000},
                            {'id': '2', 'content': 'Tudo bem, e você?', 'author': 'Você', 'timestamp': 1642248660000}
                        ]
                    },
                    {
                        '_id': '507f1f77bcf86cd799439012',
                        'type': 'CLALL',
                        'timestamp': '2024-01-14T15:45:00Z',
                        'totalDeleted': 150,
                        'dms': [
                            {'id': '123', 'recipient': 'Amigo1', 'deletedCount': 50},
                            {'id': '456', 'recipient': 'Amigo2', 'deletedCount': 100}
                        ]
                    }
                ];
                
                return {
                    statusCode: 200,
                    headers,
                    body: JSON.stringify(sampleBackups),
                };
            }

            // Buscar backups do MongoDB
            const backupsCollection = db.collection('backups');
            const backups = await backupsCollection.find().sort({ timestamp: -1 }).toArray();

            // Converter ObjectId para string
            const serializedBackups = backups.map(backup => ({
                ...backup,
                _id: backup._id.toString()
            }));

            return {
                statusCode: 200,
                headers,
                body: JSON.stringify(serializedBackups),
            };

        } else if (event.httpMethod === 'DELETE') {
            // Deletar backup
            const pathParts = event.path.split('/');
            const backupId = pathParts[pathParts.length - 1];

            const authHeader = event.headers.authorization || event.headers.Authorization;

            if (!authHeader || !authHeader.startsWith('Bearer ')) {
                return {
                    statusCode: 401,
                    headers,
                    body: JSON.stringify({ error: 'Token de autorização necessário' }),
                };
            }

            const token = authHeader.split(' ')[1];

            if (!validateToken(token)) {
                return {
                    statusCode: 401,
                    headers,
                    body: JSON.stringify({ error: 'Token inválido' }),
                };
            }

            const db = await connectToDatabase();

            if (!db) {
                // Simular sucesso no modo de desenvolvimento
                return {
                    statusCode: 200,
                    headers,
                    body: JSON.stringify({ message: 'Backup deletado com sucesso (modo desenvolvimento)' }),
                };
            }

            // Deletar backup do MongoDB
            const backupsCollection = db.collection('backups');
            const result = await backupsCollection.deleteOne({ _id: new ObjectId(backupId) });

            if (result.deletedCount > 0) {
                return {
                    statusCode: 200,
                    headers,
                    body: JSON.stringify({ message: 'Backup deletado com sucesso' }),
                };
            } else {
                return {
                    statusCode: 404,
                    headers,
                    body: JSON.stringify({ error: 'Backup não encontrado' }),
                };
            }

        } else {
            return {
                statusCode: 405,
                headers,
                body: JSON.stringify({ error: 'Método não permitido' }),
            };
        }

    } catch (error) {
        console.error('Erro na função:', error);
        return {
            statusCode: 500,
            headers,
            body: JSON.stringify({ error: 'Erro interno do servidor' }),
        };
    }
};

