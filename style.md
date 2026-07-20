Design System — S_OP_WORKFLOW

Guia completo de design para replicar o visual deste projeto em outro software.
Stack base: Next.js + Tailwind CSS v4 + shadcn/ui + Radix UI + lucide-react

1. Paleta de cores
Tokens semânticos (CSS Variables)
Cole estas variáveis no seu globals.css:

@layer base {
  :root {
    --background: #ffffff;
    --foreground: #1a2b38;

    --card: #ffffff;
    --card-foreground: #1a2b38;

    --popover: #ffffff;
    --popover-foreground: #1a2b38;

    --primary: #16455C;
    --primary-foreground: #ffffff;

    --secondary: #7FD9CD;
    --secondary-foreground: #16455C;

    --muted: #f5f5f5;
    --muted-foreground: #6b7280;

    --accent: #7FD9CD;
    --accent-foreground: #16455C;

    --destructive: #ef4444;
    --destructive-foreground: #ffffff;

    --border: #e5e7eb;
    --input: #e5e7eb;
    --ring: #16455C;

    --radius: 0.5rem;

    /* Sidebar */
    --sidebar-bg: #16455C;
    --sidebar-fg: #f0fffe;
    --sidebar-accent: #7FD9CD;
    --sidebar-border: #1e5570;
  }

  @media (prefers-color-scheme: dark) {
    :root {
      --background: #0f1e26;
      --foreground: #f0fffe;

      --card: #152534;
      --card-foreground: #f0fffe;

      --popover: #152534;
      --popover-foreground: #f0fffe;

      --primary: #7FD9CD;
      --primary-foreground: #16455C;

      --secondary: #16455C;
      --secondary-foreground: #f0fffe;

      --muted: #1a2f3d;
      --muted-foreground: #94a3b8;

      --accent: #1e5570;
      --accent-foreground: #f0fffe;

      --border: #1e3a4c;
      --input: #1e3a4c;
      --ring: #7FD9CD;
    }
  }
}
Referência rápida de cores brutas
Nome	Hex	Uso
Navy (brand)	#16455C	Sidebar, primary buttons, ring
Teal (accent)	#7FD9CD	Accent, secondary, highlights
Green	#2E9B7C	Status "success" alternativo
Surface	#F5F5F5	Background de páginas internas
Dark text	#2B2B2B	Texto geral
Muted text	#6b7280	Labels, placeholders
Border	#e5e7eb	Bordas de cards, inputs
Destructive	#ef4444	Erros, alertas críticos
2. Tipografia
Fonte principal: Geist Sans
Fonte mono: Geist Mono

Instalação (Next.js)
// app/layout.tsx
import { Geist, Geist_Mono } from "next/font/google";

const geistSans = Geist({ subsets: ["latin"], variable: "--font-geist-sans" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" });

export default function RootLayout({ children }) {
  return (
    <html lang="pt-BR">
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
        {children}
      </body>
    </html>
  );
}
Escala tipográfica
Classe Tailwind	Tamanho	Uso
text-xs	12px	Badges, captions
text-sm	14px	Labels, body secundário
text-base	16px	Body principal
text-lg	18px	Subtítulos
text-xl	20px	Títulos de seção
text-2xl+	24px+	Títulos de página
Pesos: font-normal, font-medium, font-semibold, font-bold

3. Border radius
Token	Valor	Uso
rounded-sm	0.125rem	Elementos muito pequenos
rounded-md	0.375rem	Inputs, botões
rounded-lg	0.5rem	Tabs, dropdowns (padrão)
rounded-xl	0.75rem	Cards
rounded-full	9999px	Badges, avatares
4. Sombras
Classe	Uso
shadow-sm	Cards, dropdown content
shadow-md	Tooltips, popovers
shadow-lg	Dialogs, alert dialogs, sheets
5. Componentes — especificação
Button
// Variantes disponíveis:
// default | destructive | outline | secondary | ghost | link
// Tamanhos: default (h-9) | sm (h-8) | lg (h-10) | icon (h-9 w-9)

<Button variant="default">Confirmar</Button>
<Button variant="outline">Cancelar</Button>
<Button variant="destructive">Excluir</Button>
<Button variant="ghost" size="icon"><Icon /></Button>
Estilo padrão:

Background: var(--primary) → #16455C
Text: var(--primary-foreground) → branco
Hover: 90% opacity
Border radius: rounded-md
Focus ring: ring-[var(--ring)] ring-offset-2
Card
<Card>
  <CardHeader>
    <CardTitle>Título</CardTitle>
    <CardDescription>Subtítulo ou descrição</CardDescription>
  </CardHeader>
  <CardContent>Conteúdo</CardContent>
  <CardFooter>Ações</CardFooter>
</Card>
Estilo:

Background: var(--card)
Border: 1px solid var(--border)
Border radius: rounded-xl
Padding: p-6
Shadow: shadow-sm
Badge
// Variantes: default | secondary | destructive | outline | success | warning

<Badge variant="success">Aprovado</Badge>
<Badge variant="destructive">Reprovado</Badge>
<Badge variant="warning">Pendente</Badge>
<Badge variant="outline">Rascunho</Badge>
Cores de status:

Variante	Background	Texto
default	var(--primary)	branco
secondary	var(--secondary)	#16455C
destructive	#ef4444	branco
success	#d1fae5 (emerald-100)	#065f46
warning	#fef3c7 (amber-100)	#92400e
outline	transparente	borda visível
Shape: rounded-full, px-2.5 py-0.5, text-xs font-medium

Input
<Input placeholder="Digite aqui..." />
Estilo:

Height: h-9
Padding: px-3 py-1
Border: 1px solid var(--input) → #e5e7eb
Background: branco
Text: #111827
Placeholder: #9ca3af
Focus: ring-1 ring-[var(--ring)]
Border radius: rounded-md
Table
<Table>
  <TableHeader>
    <TableRow>
      <TableHead>Nome</TableHead>
      <TableHead>Status</TableHead>
    </TableRow>
  </TableHeader>
  <TableBody>
    <TableRow>
      <TableCell>João</TableCell>
      <TableCell><Badge variant="success">Ativo</Badge></TableCell>
    </TableRow>
  </TableBody>
</Table>
Estilo:

Largura: w-full
Header: text-xs font-medium text-[var(--muted-foreground)] uppercase
Row hover: bg-[var(--muted)]/50
Bordas inferiores em cada linha: border-b border-[var(--border)]
Overflow: overflow-x-auto no container
Dialog / Modal
<Dialog>
  <DialogTrigger asChild>
    <Button>Abrir</Button>
  </DialogTrigger>
  <DialogContent>
    <DialogHeader>
      <DialogTitle>Título</DialogTitle>
      <DialogDescription>Descrição</DialogDescription>
    </DialogHeader>
    {/* conteúdo */}
    <DialogFooter>
      <Button variant="outline">Cancelar</Button>
      <Button>Confirmar</Button>
    </DialogFooter>
  </DialogContent>
</Dialog>
Estilo:

Overlay: bg-black/60 backdrop-blur-sm
Content: max-w-lg, centralizado
Border radius: rounded-xl
Animações: fade + zoom (200ms)
Botão fechar: ícone X (lucide) no canto superior direito
Sheet (painel lateral deslizante)
<Sheet>
  <SheetTrigger asChild><Button>Abrir painel</Button></SheetTrigger>
  <SheetContent side="right">
    <SheetHeader>
      <SheetTitle>Título</SheetTitle>
    </SheetHeader>
    {/* conteúdo */}
  </SheetContent>
</Sheet>
Estilo:

Lados disponíveis: top | bottom | left | right
Largura (left/right): w-3/4 max-w-sm
Overlay: bg-black/60 backdrop-blur-sm
Animação: slide-in/out (300ms)
Tabs
<Tabs defaultValue="tab1">
  <TabsList>
    <TabsTrigger value="tab1">Tab 1</TabsTrigger>
    <TabsTrigger value="tab2">Tab 2</TabsTrigger>
  </TabsList>
  <TabsContent value="tab1">Conteúdo 1</TabsContent>
  <TabsContent value="tab2">Conteúdo 2</TabsContent>
</Tabs>
Estilo:

TabsList: bg-[var(--muted)] h-9 rounded-lg p-1
TabsTrigger ativo: bg-[var(--background)] shadow-sm rounded-md
TabsTrigger inativo: text-[var(--muted-foreground)]
Select
<Select>
  <SelectTrigger className="w-[200px]">
    <SelectValue placeholder="Selecione..." />
  </SelectTrigger>
  <SelectContent>
    <SelectItem value="opcao1">Opção 1</SelectItem>
    <SelectItem value="opcao2">Opção 2</SelectItem>
  </SelectContent>
</Select>
Estilo:

Trigger: h-9, fundo branco, border border-[var(--input)]
Content: max-h-96, shadow-md, rounded-md
Item hover/focus: bg-[var(--accent)]
Avatar
<Avatar>
  <AvatarImage src="/foto.jpg" alt="Nome" />
  <AvatarFallback>WG</AvatarFallback>
</Avatar>
Estilo:

Tamanho padrão: h-10 w-10
Shape: rounded-full
Fallback: bg-[var(--muted)], texto var(--muted-foreground)
Iniciais: 2 letras maiúsculas, text-sm font-semibold
6. Layout — Sidebar + Header
Estrutura base
┌─────────────────────────────────────────────────┐
│  HEADER (h-14, fundo branco, border-b)           │
├──────────┬──────────────────────────────────────┤
│          │                                       │
│ SIDEBAR  │   MAIN CONTENT                        │
│ w-64     │   bg-[#F5F5F5]  p-6                  │
│ bg-      │                                       │
│ #16455C  │                                       │
│          │                                       │
└──────────┴──────────────────────────────────────┘
Sidebar
Desktop:

Largura expandida: w-64
Largura colapsada: w-16
Background: #16455C
Texto: #f0fffe
Accent (item ativo): #7FD9CD
Borda direita: border-r border-[#1e5570]
Mobile:

Drawer fixo: fixed inset-y-0 left-0 z-40 w-72
Overlay: bg-black/60
Animação: slide-in da esquerda
Item de navegação — estados:

Estado	Background	Texto/Ícone
Default	transparente	#f0fffe
Hover	rgba(127,217,205,0.15)	#7FD9CD
Ativo	rgba(127,217,205,0.25)	#7FD9CD
Header
Background: branco
Border bottom: border-b border-[var(--border)]
Height: h-14
Conteúdo: flex items-center justify-between px-4
Esquerda: botão menu (mobile) / toggle collapse (desktop) + título da página
Direita: ícone notificação + avatar com dropdown
7. Utilitários — função cn()
Instale e use para mesclar classes Tailwind de forma segura:

npm install clsx tailwind-merge
// lib/utils.ts
import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
8. Animações padrão
Adicione ao globals.css:

@keyframes fade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}
@keyframes fade-out {
  from { opacity: 1; }
  to { opacity: 0; }
}
@keyframes zoom-in {
  from { transform: scale(0.95); opacity: 0; }
  to { transform: scale(1); opacity: 1; }
}
@keyframes zoom-out {
  from { transform: scale(1); opacity: 1; }
  to { transform: scale(0.95); opacity: 0; }
}
@keyframes slide-in-from-right {
  from { transform: translateX(100%); }
  to { transform: translateX(0); }
}
@keyframes slide-out-to-right {
  from { transform: translateX(0); }
  to { transform: translateX(100%); }
}
Durações:

Dialogs / Dropdowns: 200ms ease-out
Sheets / Drawers: 300ms ease-in-out
Toasts: 300–500ms
9. Z-index
Camada	z-index
Sidebar overlay	40
Dialogs / Sheets	50
Toast	100
10. Scrollbar personalizada
::-webkit-scrollbar { width: 6px; height: 6px; }
::-webkit-scrollbar-track { background: transparent; }
::-webkit-scrollbar-thumb { background: #d1d5db; border-radius: 3px; }
::-webkit-scrollbar-thumb:hover { background: #9ca3af; }
11. Dependências npm
# Core
npm install tailwindcss @tailwindcss/postcss
npm install class-variance-authority clsx tailwind-merge

# Radix UI (instale conforme os componentes que usar)
npm install @radix-ui/react-dialog
npm install @radix-ui/react-dropdown-menu
npm install @radix-ui/react-select
npm install @radix-ui/react-tabs
npm install @radix-ui/react-avatar
npm install @radix-ui/react-label
npm install @radix-ui/react-sheet  # ou @radix-ui/react-dialog

# Ícones
npm install lucide-react

# Formulários
npm install react-hook-form zod @hookform/resolvers
Ou use o CLI do shadcn/ui para adicionar componentes automaticamente:

npx shadcn@latest init
npx shadcn@latest add button card badge input table dialog select tabs avatar sheet
12. Configuração shadcn/ui (components.json)
{
  "style": "default",
  "rsc": true,
  "tsx": true,
  "tailwind": {
    "css": "src/app/globals.css",
    "baseColor": "slate",
    "cssVariables": true,
    "prefix": ""
  },
  "aliases": {
    "components": "@/components",
    "utils": "@/lib/utils",
    "ui": "@/components/ui",
    "lib": "@/lib",
    "hooks": "@/hooks"
  },
  "iconLibrary": "lucide"
}
13. Checklist de implementação
 Instalar Tailwind CSS v4 e configurar PostCSS
 Colar as CSS Variables na seção :root do globals.css
 Configurar as fontes Geist Sans e Geist Mono
 Inicializar shadcn/ui com npx shadcn@latest init
 Adicionar os componentes via CLI do shadcn
 Implementar a função cn() em lib/utils.ts
 Criar a estrutura de layout: Sidebar + Header + Main
 Aplicar scrollbar customizada no globals.css
 Adicionar as animações ao globals.css
 Testar dark mode (opcional — projeto usa light mode como padrão corporativo)

 ## header - task-01
 - criar o header para as paginas privadas com o nome a esquerda e a direita o avatar de usuário e o link para sair da aplicação , que redireciona para a pagina de login.

 ## Pagina principal- task -02
 - quando entramos com email e senha, vamos estar na pagina principal, ela deve ter uma tabela de todos os cenários referentes aquele usuário , tanto cenários que ele criou quanto cenáros que ele foi inserido como colaborador ou aprovador , essa tabela deve ter os campos id | nome do cenário | criado por | data de criação | status atual | e um action campo com 3 actions buttons , excluir, enviar para fila de processamento e analisar.
 - no campo do status do cenário colocar uma badge.
 - essa tabela pega do meio para a parte inferior da tela e deve ter paginação na busca de cenários (20)
 - e deve ter o botão para inserir um novo cenário

  ## Pagina de detalhe do cenário task-03
  - ao clicar no action button analisar, o usuário deve ser encaminhado para a pagina de detalhe do cenário , onde é possível ver dados sobre o cenário importado como :
  -numero de linhas,
  - numero de itens diferentes unicos 
  - numero de cds diferentes, 
  - um grafico de barras por mes , mostrando o total vendido em quantidade de cada mês importado.
  - o mesmo gráfico por BU
  - além de uma tabela com os dados de importação, essa tabela tera as mesmas colunas da planilha iportada , paginada em 50 itens

  ## Pagina de detalhe do cenário task-04
  - Na pagina de detalhe do cenário , abaixo do nome do cenário ,vamos criar uma imagem de um workflow , uma linha ligando todas as etapas e ele deverá estar indicando a estapa atual do cenário, crie uma imagem moderna que remeta a tecnologia , como as usadas para acompanhar status dos pedidos dentro de um e-comerce, no workflow embaixo de cada etapara deve mostrar quem executou e a data.
  - Os nomes dos componetes do cenários e seus roles devem aparecer tabm.
  - O grafico de quantidade mês ficou estreito, pode deixar ele com a largura total ali da div e reajustar o grafico das bUs junto com os cards, considere as melhores praticas de layout e preste tenção aos alinhamentos.

  - Na tabela dos dados imprtados colocar os filtro de códifo de itens.
  - outro ponto, use um pouco de shadow nos cards , graficos tabelas , em todos os componentes para dar um efeito.

  - No canto direto deixe uma coluna de mensagens , será um chat assincrono do cenário, crie a tabela no banco para salvar as mensagens e as rotas necessárias, nesse chat os colaboradores cadastrados vão poder deixar mesnagens , como um chat mesmo com o nome e a hora da mensagem,