import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button.jsx'
import { Input } from '@/components/ui/input.jsx'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card.jsx'
import { Badge } from '@/components/ui/badge.jsx'
import { Trash2, MessageCircle, Users, Clock } from 'lucide-react'
import './App.css'

function App() {
  const [token, setToken] = useState('')
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [backups, setBackups] = useState([])
  const [loading, setLoading] = useState(false)

  // Verificar se o token é válido
  const validateToken = async (userToken) => {
    try {
      // Usar Netlify Functions
      const response = await fetch('/.netlify/functions/validate-token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ token: userToken }),
      })
      return response.ok
    } catch (error) {
      console.error('Erro ao validar token:', error)
      return false
    }
  }

  // Buscar backups do usuário
  const fetchBackups = async () => {
    setLoading(true)
    try {
      const response = await fetch(`/.netlify/functions/backups?token=${token}`)
      const data = await response.json()
      setBackups(data)
    } catch (error) {
      console.error('Erro ao buscar backups:', error)
    } finally {
      setLoading(false)
    }
  }

  // Deletar backup
  const deleteBackup = async (backupId) => {
    try {
      await fetch(`/.netlify/functions/backups/${backupId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      })
      // Atualizar lista de backups
      fetchBackups()
    } catch (error) {
      console.error('Erro ao deletar backup:', error)
    }
  }

  // Autenticar usuário
  const handleAuth = async () => {
    if (!token.trim()) return
    
    setLoading(true)
    const isValid = await validateToken(token)
    
    if (isValid) {
      setIsAuthenticated(true)
      await fetchBackups()
    } else {
      alert('Token inválido. Verifique suas credenciais.')
    }
    setLoading(false)
  }

  // Formatar data
  const formatDate = (date) => {
    return new Date(date).toLocaleString('pt-BR')
  }

  // Renderizar mensagem individual
  const renderMessage = (message, isUser) => (
    <div
      key={message.id}
      className={`flex mb-2 ${isUser ? 'justify-end' : 'justify-start'}`}
    >
      <div
        className={`max-w-xs lg:max-w-md px-4 py-2 rounded-lg ${
          isUser
            ? 'bg-blue-500 text-white rounded-br-none'
            : 'bg-gray-200 text-gray-800 rounded-bl-none'
        }`}
      >
        <div className="text-sm font-medium mb-1">{message.author}</div>
        <div className="text-sm">{message.content}</div>
        <div className="text-xs opacity-70 mt-1">
          {formatDate(message.timestamp)}
        </div>
      </div>
    </div>
  )

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-pink-100 to-blue-100 flex items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <img 
              src="https://i.imgur.com/uwwkAnX.png" 
              alt="Logo" 
              className="w-16 h-16 mx-auto mb-4"
            />
            <CardTitle className="text-2xl font-bold text-gray-800">
              WhatsApp Backup Viewer
            </CardTitle>
            <p className="text-gray-600">
              Digite seu token para acessar seus backups
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            <Input
              type="password"
              placeholder="Digite seu token de usuário"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && handleAuth()}
            />
            <Button 
              onClick={handleAuth} 
              disabled={loading || !token.trim()}
              className="w-full"
            >
              {loading ? 'Validando...' : 'Acessar Backups'}
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-pink-100 to-blue-100">
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <img 
                src="https://i.imgur.com/uwwkAnX.png" 
                alt="Logo" 
                className="w-8 h-8"
              />
              <h1 className="text-2xl font-bold text-gray-800">
                WhatsApp Backup Viewer
              </h1>
            </div>
            <Button 
              variant="outline" 
              onClick={() => {
                setIsAuthenticated(false)
                setToken('')
                setBackups([])
              }}
            >
              Sair
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {loading ? (
          <div className="text-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto"></div>
            <p className="mt-4 text-gray-600">Carregando backups...</p>
          </div>
        ) : backups.length === 0 ? (
          <div className="text-center py-12">
            <MessageCircle className="w-16 h-16 text-gray-400 mx-auto mb-4" />
            <h2 className="text-xl font-semibold text-gray-600 mb-2">
              Nenhum backup encontrado
            </h2>
            <p className="text-gray-500">
              Seus backups aparecerão aqui quando você usar as funções CL ou CLALL
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold text-gray-800">
                Seus Backups ({backups.length})
              </h2>
              <Button onClick={fetchBackups} variant="outline">
                Atualizar
              </Button>
            </div>

            {backups.map((backup) => (
              <Card key={backup._id} className="overflow-hidden">
                <CardHeader className="bg-gray-50">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <Badge variant={backup.type === 'CL' ? 'default' : 'secondary'}>
                        {backup.type}
                      </Badge>
                      <div>
                        <CardTitle className="text-lg">
                          {backup.type === 'CL' ? 'Backup de DM Única' : 'Backup de Todas as DMs'}
                        </CardTitle>
                        <div className="flex items-center space-x-4 text-sm text-gray-600 mt-1">
                          <div className="flex items-center space-x-1">
                            <Clock className="w-4 h-4" />
                            <span>{formatDate(backup.timestamp)}</span>
                          </div>
                          <div className="flex items-center space-x-1">
                            <MessageCircle className="w-4 h-4" />
                            <span>{backup.deletedCount || backup.totalDeleted} mensagens</span>
                          </div>
                        </div>
                      </div>
                    </div>
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => deleteBackup(backup._id)}
                    >
                      <Trash2 className="w-4 h-4 mr-2" />
                      Deletar Backup
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="p-6">
                  {backup.type === 'CL' && backup.messages && (
                    <div className="space-y-2">
                      <h4 className="font-medium text-gray-800 mb-4">
                        Mensagens da Conversa:
                      </h4>
                      <div className="max-h-96 overflow-y-auto bg-gray-50 rounded-lg p-4">
                        {backup.messages.map((message) =>
                          renderMessage(message, message.author.includes('Você'))
                        )}
                      </div>
                    </div>
                  )}
                  
                  {backup.type === 'CLALL' && backup.dms && (
                    <div className="space-y-2">
                      <h4 className="font-medium text-gray-800 mb-4">
                        DMs Processadas:
                      </h4>
                      <div className="grid gap-2">
                        {backup.dms.map((dm, index) => (
                          <div key={index} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                            <div className="flex items-center space-x-3">
                              <Users className="w-4 h-4 text-gray-500" />
                              <span className="font-medium">{dm.recipient}</span>
                            </div>
                            <Badge variant="outline">
                              {dm.deletedCount} mensagens
                            </Badge>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </main>
    </div>
  )
}

export default App

