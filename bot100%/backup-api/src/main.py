import os
import sys
# DON'T CHANGE THIS !!!
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from flask import Flask, send_from_directory, request, jsonify
from flask_cors import CORS
from pymongo import MongoClient
from dotenv import load_dotenv
from bson import ObjectId
import json

# Carregar variáveis de ambiente
load_dotenv()

app = Flask(__name__, static_folder=os.path.join(os.path.dirname(__file__), 'static'))
app.config['SECRET_KEY'] = 'asdf#FGSgvasgf$5$WGT'

# Habilitar CORS
CORS(app)

# Configuração do MongoDB
MONGODB_URI = os.getenv('MONGODB_URI')
if MONGODB_URI and MONGODB_URI != 'mongodb+srv://username:password@cluster.mongodb.net/database?retryWrites=true&w=majority':
    try:
        client = MongoClient(MONGODB_URI)
        db = client.get_database()
        print("✅ Conectado ao MongoDB com sucesso!")
    except Exception as e:
        print(f"⚠️ Erro ao conectar ao MongoDB: {e}")
        print("⚠️ Usando modo de desenvolvimento sem MongoDB")
        db = None
else:
    print("⚠️ MONGODB_URI não configurada. Usando modo de desenvolvimento.")
    db = None

# Função para validar token (simulada)
def validate_token(token):
    # Aqui você implementaria a validação real do token
    # Por enquanto, vamos simular que qualquer token não vazio é válido
    return token and len(token) > 0

# Converter ObjectId para string para JSON
class JSONEncoder(json.JSONEncoder):
    def default(self, o):
        if isinstance(o, ObjectId):
            return str(o)
        return json.JSONEncoder.default(self, o)

app.json_encoder = JSONEncoder

@app.route('/api/validate-token', methods=['POST'])
def validate_user_token():
    data = request.get_json()
    token = data.get('token')
    
    if validate_token(token):
        return jsonify({'valid': True}), 200
    else:
        return jsonify({'valid': False}), 401

@app.route('/api/backups', methods=['GET'])
def get_backups():
    token = request.args.get('token')
    
    if not validate_token(token):
        return jsonify({'error': 'Token inválido'}), 401
    
    try:
        if db is None:
            # Dados de exemplo para desenvolvimento
            sample_backups = [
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
            ]
            return jsonify(sample_backups), 200
        
        # Buscar backups do usuário no MongoDB
        backups_collection = db.backups
        backups = list(backups_collection.find().sort('timestamp', -1))
        
        # Converter ObjectId para string
        for backup in backups:
            backup['_id'] = str(backup['_id'])
        
        return jsonify(backups), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/backups/<backup_id>', methods=['DELETE'])
def delete_backup(backup_id):
    auth_header = request.headers.get('Authorization')
    
    if not auth_header or not auth_header.startswith('Bearer '):
        return jsonify({'error': 'Token de autorização necessário'}), 401
    
    token = auth_header.split(' ')[1]
    
    if not validate_token(token):
        return jsonify({'error': 'Token inválido'}), 401
    
    try:
        if db is None:
            # Simular sucesso no modo de desenvolvimento
            return jsonify({'message': 'Backup deletado com sucesso (modo desenvolvimento)'}), 200
        
        # Deletar backup do MongoDB
        backups_collection = db.backups
        result = backups_collection.delete_one({'_id': ObjectId(backup_id)})
        
        if result.deleted_count > 0:
            return jsonify({'message': 'Backup deletado com sucesso'}), 200
        else:
            return jsonify({'error': 'Backup não encontrado'}), 404
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/', defaults={'path': ''})
@app.route('/<path:path>')
def serve(path):
    static_folder_path = app.static_folder
    if static_folder_path is None:
        return "Static folder not configured", 404

    if path != "" and os.path.exists(os.path.join(static_folder_path, path)):
        return send_from_directory(static_folder_path, path)
    else:
        index_path = os.path.join(static_folder_path, 'index.html')
        if os.path.exists(index_path):
            return send_from_directory(static_folder_path, 'index.html')
        else:
            return "index.html not found", 404

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000, debug=True)

