export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      areas_cobertura: {
        Row: {
          ativo: boolean
          cep_fim: string
          cep_inicio: string
          created_at: string
          descricao: string | null
          regiao: string | null
          id: string
          taxa_entrega: number
        }
        Insert: {
          ativo?: boolean
          cep_fim: string
          cep_inicio: string
          created_at?: string
          descricao?: string | null
          regiao?: string | null
          id?: string
          taxa_entrega?: number
        }
        Update: {
          ativo?: boolean
          cep_fim?: string
          cep_inicio?: string
          created_at?: string
          descricao?: string | null
          regiao?: string | null
          id?: string
          taxa_entrega?: number
        }
        Relationships: []
      }
      clientes: {
        Row: {
          created_at: string
          email: string
          id: string
          nome: string
          telefone: string
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          nome: string
          telefone: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          nome?: string
          telefone?: string
        }
        Relationships: []
      }
      cupons: {
        Row: {
          apenas_primeira_compra: boolean
          ativo: boolean
          codigo: string
          created_at: string
          percentual: number
          valido_ate: string | null
        }
        Insert: {
          apenas_primeira_compra?: boolean
          ativo?: boolean
          codigo: string
          created_at?: string
          percentual: number
          valido_ate?: string | null
        }
        Update: {
          apenas_primeira_compra?: boolean
          ativo?: boolean
          codigo?: string
          created_at?: string
          percentual?: number
          valido_ate?: string | null
        }
        Relationships: []
      }
      enderecos: {
        Row: {
          bairro: string
          cep: string
          cidade: string
          cliente_id: string
          complemento: string | null
          created_at: string
          id: string
          numero: string
          rua: string
          uf: string
        }
        Insert: {
          bairro: string
          cep: string
          cidade: string
          cliente_id: string
          complemento?: string | null
          created_at?: string
          id?: string
          numero: string
          rua: string
          uf: string
        }
        Update: {
          bairro?: string
          cep?: string
          cidade?: string
          cliente_id?: string
          complemento?: string | null
          created_at?: string
          id?: string
          numero?: string
          rua?: string
          uf?: string
        }
        Relationships: [
          {
            foreignKeyName: "enderecos_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
        ]
      }
      itens_pedido: {
        Row: {
          created_at: string
          id: string
          pedido_id: string
          preco_unitario: number
          produto_id: string
          quantidade: number
        }
        Insert: {
          created_at?: string
          id?: string
          pedido_id: string
          preco_unitario: number
          produto_id: string
          quantidade: number
        }
        Update: {
          created_at?: string
          id?: string
          pedido_id?: string
          preco_unitario?: number
          produto_id?: string
          quantidade?: number
        }
        Relationships: [
          {
            foreignKeyName: "itens_pedido_pedido_id_fkey"
            columns: ["pedido_id"]
            isOneToOne: false
            referencedRelation: "pedidos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "itens_pedido_produto_id_fkey"
            columns: ["produto_id"]
            isOneToOne: false
            referencedRelation: "produtos"
            referencedColumns: ["id"]
          },
        ]
      }
      pedidos: {
        Row: {
          cliente_id: string
          cpf_hash: string | null
          cupom_codigo: string | null
          desconto: number
          created_at: string
          endereco_id: string
          horario_entrega: string
          id: string
          mercadopago_payment_id: string | null
          mercadopago_preference_id: string | null
          observacoes: string | null
          pix_lock_until: string | null
          status: Database["public"]["Enums"]["status_pedido"]
          updated_at: string
          user_id: string | null
          valor_total: number
        }
        Insert: {
          cliente_id: string
          cpf_hash?: string | null
          cupom_codigo?: string | null
          desconto?: number
          created_at?: string
          endereco_id: string
          horario_entrega: string
          id?: string
          mercadopago_payment_id?: string | null
          mercadopago_preference_id?: string | null
          observacoes?: string | null
          pix_lock_until?: string | null
          status?: Database["public"]["Enums"]["status_pedido"]
          updated_at?: string
          user_id?: string | null
          valor_total: number
        }
        Update: {
          cliente_id?: string
          cpf_hash?: string | null
          cupom_codigo?: string | null
          desconto?: number
          created_at?: string
          endereco_id?: string
          horario_entrega?: string
          id?: string
          mercadopago_payment_id?: string | null
          mercadopago_preference_id?: string | null
          observacoes?: string | null
          pix_lock_until?: string | null
          status?: Database["public"]["Enums"]["status_pedido"]
          updated_at?: string
          user_id?: string | null
          valor_total?: number
        }
        Relationships: [
          {
            foreignKeyName: "pedidos_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pedidos_endereco_id_fkey"
            columns: ["endereco_id"]
            isOneToOne: false
            referencedRelation: "enderecos"
            referencedColumns: ["id"]
          },
        ]
      }
      pratos: {
        Row: {
          ativo: boolean
          categoria: string
          created_at: string
          destaque: boolean
          id: string
          imagem_url: string | null
          nome: string
          ordem: number
          resumo: string | null
          rotulo_variacao: string | null
          slug: string
          sobre: Json
          updated_at: string
        }
        Insert: {
          ativo?: boolean
          categoria?: string
          created_at?: string
          destaque?: boolean
          id?: string
          imagem_url?: string | null
          nome: string
          ordem?: number
          resumo?: string | null
          rotulo_variacao?: string | null
          slug: string
          sobre?: Json
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          categoria?: string
          created_at?: string
          destaque?: boolean
          id?: string
          imagem_url?: string | null
          nome?: string
          ordem?: number
          resumo?: string | null
          rotulo_variacao?: string | null
          slug?: string
          sobre?: Json
          updated_at?: string
        }
        Relationships: []
      }
      produtos: {
        Row: {
          ativo: boolean
          categoria: string
          created_at: string
          descricao: string | null
          estoque: number
          gramatura_g: number | null
          id: string
          imagem_url: string | null
          ingredientes: string | null
          nome: string
          nota_oleos: string | null
          ordem: number
          prato_id: string | null
          preco: number
          selos: string[]
          sobre: Json
          updated_at: string
          variacao: string | null
        }
        Insert: {
          ativo?: boolean
          categoria: string
          created_at?: string
          descricao?: string | null
          estoque?: number
          gramatura_g?: number | null
          id?: string
          imagem_url?: string | null
          ingredientes?: string | null
          nome: string
          nota_oleos?: string | null
          ordem?: number
          prato_id?: string | null
          preco: number
          selos?: string[]
          sobre?: Json
          updated_at?: string
          variacao?: string | null
        }
        Update: {
          ativo?: boolean
          categoria?: string
          created_at?: string
          descricao?: string | null
          estoque?: number
          gramatura_g?: number | null
          id?: string
          imagem_url?: string | null
          ingredientes?: string | null
          nome?: string
          nota_oleos?: string | null
          ordem?: number
          prato_id?: string | null
          preco?: number
          selos?: string[]
          sobre?: Json
          updated_at?: string
          variacao?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "produtos_prato_id_fkey"
            columns: ["prato_id"]
            isOneToOne: false
            referencedRelation: "pratos"
            referencedColumns: ["id"]
          },
        ]
      }
      rate_limits: {
        Row: {
          count: number
          key: string
          updated_at: string
          window_start: string
        }
        Insert: {
          count?: number
          key: string
          updated_at?: string
          window_start?: string
        }
        Update: {
          count?: number
          key?: string
          updated_at?: string
          window_start?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      cliente_ja_comprou: {
        Args: {
          p_email: string | null
          p_telefone: string | null
          p_cpf_hash: string | null
          p_user_id: string | null
        }
        Returns: boolean
      }
      consumir_limite: {
        Args: {
          p_chave: string
          p_limite: number
          p_janela_segundos: number
        }
        Returns: number
      }
    }
    Enums: {
      app_role: "admin" | "user"
      status_pedido:
        | "pendente"
        | "pagamento_confirmado"
        | "em_preparo"
        | "saiu_para_entrega"
        | "entregue"
        | "cancelado"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "user"],
      status_pedido: [
        "pendente",
        "pagamento_confirmado",
        "em_preparo",
        "saiu_para_entrega",
        "entregue",
        "cancelado",
      ],
    },
  },
} as const
