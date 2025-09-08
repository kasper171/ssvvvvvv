const { MongoClient } = require('mongodb');

// Função para validar token (simulada)
function validateToken(token) {
    // Aqui você implementaria a validação real do token
    // Por enquanto, vamos simular que qualquer token não vazio é válido
    return token && token.length > 0;
}

exports.handler = async (event, context) => {
    // Configurar CORS
    const headers = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
    };

    // Responder a requisições OPTIONS (preflight)
    if (event.httpMethod === 'OPTIONS') {
        return {
            statusCode: 200,
            headers,
            body: '',
        };
    }

    if (event.httpMethod !== 'POST') {
        return {
            statusCode: 405,
            headers,
            body: JSON.stringify({ error: 'Método não permitido' }),
        };
    }

    try {
        const data = JSON.parse(event.body);
        const token = data.token;

        if (validateToken(token)) {
            return {
                statusCode: 200,
                headers,
                body: JSON.stringify({ valid: true }),
            };
        } else {
            return {
                statusCode: 401,
                headers,
                body: JSON.stringify({ valid: false }),
            };
        }
    } catch (error) {
        return {
            statusCode: 500,
            headers,
            body: JSON.stringify({ error: 'Erro interno do servidor' }),
        };
    }
};

