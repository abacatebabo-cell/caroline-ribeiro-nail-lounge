window.CONFIG = {
  SUPABASE_URL: 'https://naklxklisyxrkdmiofvx.supabase.co',            // https://xxxx.supabase.co
  SUPABASE_KEY: 'sb_publishable_PqUYA5d6w6rVy8c2Oiv6aQ_g5CDltgZ',            // chave "publishable" (pública, pode ficar no site)
  WHATSAPP: '5511913262031',   // WhatsApp que recebe os comprovantes
  // Um Pix por procedimento, já com o valor dentro (campo 54 do código).
  PIX: {
    'Aplicação': { qr: 'qr-aplicacao.png', code: '00020126360014BR.GOV.BCB.PIX0114+55119132620315204000053039865406130.005802BR5925CAROLINE DA SILVA RIBEIRO6006OSASCO62070503***63042C1A' },
    'Manutenção': { qr: 'qr-manutencao.png', code: '00020126360014BR.GOV.BCB.PIX0114+5511913262031520400005303986540590.005802BR5925CAROLINE DA SILVA RIBEIRO6006OSASCO62070503***6304F0DA' }
  }
};
