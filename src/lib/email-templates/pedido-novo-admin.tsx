import * as React from 'react'
import {
  Body,
  Button,
  Column,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Link,
  Preview,
  Row,
  Section,
  Text,
} from '@react-email/components'
import type { TemplateEntry } from './registry'

/** Caixa que recebe o aviso de cada pedido pago. */
export const EMAIL_AVISO_PEDIDOS = 'carbodobemoficial@gmail.com'

interface Item {
  nome: string
  quantidade: number
  preco_unitario: number
}

interface Props {
  pedido_id?: string
  cliente?: { nome: string; email: string; telefone?: string | null }
  itens?: Item[]
  subtotal?: number
  taxa_entrega?: number
  desconto?: number
  cupom?: string | null
  valor_total?: number
  horario_entrega?: string | null
  retirada?: boolean
  endereco?: {
    rua: string
    numero: string
    complemento?: string | null
    bairro: string
    cidade: string
    uf: string
    cep: string
  } | null
  observacoes?: string | null
  admin_url?: string
}

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

const formatData = (iso?: string | null) => {
  if (!iso) return ''
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      weekday: 'long',
      day: '2-digit',
      month: 'long',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return iso
  }
}

const soDigitos = (s: string) => s.replace(/\D/g, '')
const linkWhatsapp = (tel: string) => {
  const d = soDigitos(tel)
  return `https://wa.me/${d.startsWith('55') ? d : `55${d}`}`
}

const totalPratos = (itens: Item[]) => itens.reduce((s, it) => s + it.quantidade, 0)

const Email = ({
  pedido_id,
  cliente,
  itens = [],
  subtotal = 0,
  taxa_entrega = 0,
  desconto = 0,
  cupom = null,
  valor_total = 0,
  horario_entrega,
  retirada = false,
  endereco,
  observacoes,
  admin_url,
}: Props) => {
  // A marca de retirada já aparece no topo; nas observações fica só o texto do cliente.
  const obs = (observacoes ?? '').replace('[RETIRADA NA LOJA]', '').trim()
  const ref = pedido_id ? `#${pedido_id.slice(0, 8).toUpperCase()}` : ''
  return (
    <Html lang="pt-BR" dir="ltr">
      <Head />
      <Preview>
        {`Novo pedido pago ${ref} — ${totalPratos(itens)} prato(s), ${brl(valor_total)}`}
      </Preview>
      <Body style={main}>
        <Container style={container}>
          <Section style={card}>
            <Heading as="h2" style={h2}>
              Novo pedido pago {ref}
            </Heading>
            <Text style={paragraph}>
              <strong>{retirada ? 'Retirada na loja' : 'Entrega'}</strong>
              {horario_entrega ? ` — ${formatData(horario_entrega)}` : ''}
            </Text>
            <Text style={paragraph}>
              <strong>Total:</strong> {brl(valor_total)} · {totalPratos(itens)} prato(s)
            </Text>
          </Section>

          {cliente && (
            <Section style={card}>
              <Heading as="h3" style={h3}>Cliente</Heading>
              <Text style={paragraph}>
                {cliente.nome}
                <br />
                <Link href={`mailto:${cliente.email}`} style={link}>{cliente.email}</Link>
                {cliente.telefone ? (
                  <>
                    <br />
                    <Link href={linkWhatsapp(cliente.telefone)} style={link}>
                      WhatsApp {cliente.telefone}
                    </Link>
                  </>
                ) : null}
              </Text>
            </Section>
          )}

          <Section style={card}>
            <Heading as="h3" style={h3}>Itens</Heading>
            {itens.map((it, i) => (
              <Row key={i} style={itemRow}>
                <Column style={itemQty}>{it.quantidade}×</Column>
                <Column style={itemName}>{it.nome}</Column>
                <Column style={itemPrice}>{brl(it.quantidade * it.preco_unitario)}</Column>
              </Row>
            ))}
            <Hr style={hr} />
            <Row style={totalRow}>
              <Column style={totalLabel}>Subtotal</Column>
              <Column style={totalValue}>{brl(subtotal)}</Column>
            </Row>
            {desconto > 0 && (
              <Row style={totalRow}>
                <Column style={totalLabel}>Desconto{cupom ? ` (cupom ${cupom})` : ''}</Column>
                <Column style={totalValue}>- {brl(desconto)}</Column>
              </Row>
            )}
            <Row style={totalRow}>
              <Column style={totalLabel}>{retirada ? 'Retirada' : 'Taxa de entrega'}</Column>
              <Column style={totalValue}>{brl(taxa_entrega)}</Column>
            </Row>
            <Row style={totalRow}>
              <Column style={totalLabelBold}>Total pago</Column>
              <Column style={totalValueBold}>{brl(valor_total)}</Column>
            </Row>
          </Section>

          {!retirada && endereco && (
            <Section style={card}>
              <Heading as="h3" style={h3}>Endereço de entrega</Heading>
              <Text style={paragraph}>
                {endereco.rua}, {endereco.numero}
                {endereco.complemento ? ` — ${endereco.complemento}` : ''}
                <br />
                {endereco.bairro} — {endereco.cidade}/{endereco.uf}
                <br />
                CEP {endereco.cep}
              </Text>
            </Section>
          )}

          {obs && (
            <Section style={card}>
              <Heading as="h3" style={h3}>Observações</Heading>
              <Text style={paragraph}>{obs}</Text>
            </Section>
          )}

          {admin_url && (
            <Section style={{ textAlign: 'center' as const, padding: '8px 0' }}>
              <Button href={admin_url} style={botao}>Abrir o painel de pedidos</Button>
            </Section>
          )}
        </Container>
      </Body>
    </Html>
  )
}

export const template = {
  component: Email,
  to: EMAIL_AVISO_PEDIDOS,
  subject: (data: Record<string, any>) => {
    const ref = data.pedido_id ? ` #${String(data.pedido_id).slice(0, 8).toUpperCase()}` : ''
    const nome = data.cliente?.nome ? ` — ${data.cliente.nome}` : ''
    const tipo = data.retirada ? ' (retirada)' : ''
    return `Novo pedido pago${ref}${nome}${tipo}`
  },
  displayName: 'Aviso de novo pedido (loja)',
  previewData: {
    pedido_id: 'a1b2c3d4-0000-0000-0000-000000000000',
    cliente: { nome: 'Maria Silva', email: 'maria@example.com', telefone: '(61) 99999-0000' },
    itens: [
      { nome: 'Gnocchi artesanal — Ragu italiano de carne moída', quantidade: 2, preco_unitario: 45 },
      { nome: 'Gnocchi artesanal — Funghi e shitake ao vinho branco', quantidade: 1, preco_unitario: 45 },
    ],
    subtotal: 135,
    taxa_entrega: 15,
    valor_total: 150,
    horario_entrega: new Date(Date.now() + 86400000).toISOString(),
    retirada: false,
    endereco: {
      rua: 'SQN 210 Bloco A',
      numero: '101',
      complemento: null,
      bairro: 'Asa Norte',
      cidade: 'Brasília',
      uf: 'DF',
      cep: '70862010',
    },
    observacoes: 'Interfone 101.',
    admin_url: 'https://carbodobem.com.br/admin',
  },
} satisfies TemplateEntry

const main = { backgroundColor: '#ffffff', fontFamily: '"Plus Jakarta Sans", Arial, sans-serif', margin: 0, padding: 0 }
const container = { maxWidth: '560px', margin: '0 auto', padding: '24px 20px' }
const card = { backgroundColor: '#F2EFE7', borderRadius: '14px', padding: '18px 20px', margin: '12px 0' }
const h2 = { color: '#0b4a3d', fontSize: '20px', margin: '0 0 8px 0' }
const h3 = { color: '#0b4a3d', fontSize: '15px', margin: '0 0 8px 0' }
const paragraph = { color: '#1a1a1a', fontSize: '14px', lineHeight: '22px', margin: '0 0 4px 0' }
const link = { color: '#0b4a3d' }
const itemRow = { padding: '4px 0' }
const itemQty = { width: '40px', color: '#0b4a3d', fontWeight: 600, fontSize: '14px', verticalAlign: 'top' as const }
const itemName = { color: '#1a1a1a', fontSize: '14px', verticalAlign: 'top' as const }
const itemPrice = { width: '90px', textAlign: 'right' as const, color: '#1a1a1a', fontSize: '14px', verticalAlign: 'top' as const }
const hr = { borderColor: '#99AA8E', margin: '10px 0' }
const totalRow = { padding: '3px 0' }
const totalLabel = { color: '#4a4a4a', fontSize: '14px' }
const totalValue = { textAlign: 'right' as const, color: '#1a1a1a', fontSize: '14px' }
const totalLabelBold = { color: '#0b4a3d', fontSize: '15px', fontWeight: 700 }
const totalValueBold = { textAlign: 'right' as const, color: '#0b4a3d', fontSize: '16px', fontWeight: 700 }
const botao = {
  display: 'inline-block',
  backgroundColor: '#0b4a3d',
  color: '#ffffff',
  padding: '10px 18px',
  borderRadius: '999px',
  fontSize: '13px',
  fontWeight: 600,
  textDecoration: 'none',
}
