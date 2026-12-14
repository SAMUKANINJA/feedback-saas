import type { Plan, Role, Status } from "./types.js";

/**
 * Demo data used by the API seed script and by the web app's browser demo.
 * Texts come in English, Portuguese and Spanish; ages are in hours before "now",
 * so the demo always looks recent.
 */
export type SeedLang = "en" | "pt" | "es";
type L = Record<SeedLang, string>;

export interface SeedUser {
  key: string;
  name: string;
  email: string;
}

export interface SeedPost {
  key: string;
  board: string;
  title: L;
  body: L;
  status: Status;
  author: string;
  votes: number;
  ageHours: number;
  comments: { author: string; body: L; internal?: boolean; ageHours: number }[];
}

export interface SeedOrg {
  name: string;
  slug: string;
  plan: Plan;
  members: { user: string; role: Role }[];
  boards: { key: string; name: L; slug: string; description: L; isPublic: boolean }[];
  posts: SeedPost[];
}

/** Password of every demo account. Shown on the sign-in page in demo mode. */
export const DEMO_PASSWORD = "demo1234";

export const SEED_USERS: SeedUser[] = [
  { key: "alex", name: "Alex Morgan", email: "alex@orbitly.dev" },
  { key: "priya", name: "Priya Shah", email: "priya@orbitly.dev" },
  { key: "diego", name: "Diego Ramos", email: "diego@orbitly.dev" },
  { key: "mia", name: "Mia Chen", email: "mia@lumenlabs.dev" },
];

export const SEED_ORGS: SeedOrg[] = [
  {
    name: "Orbitly",
    slug: "orbitly",
    plan: "PRO",
    members: [
      { user: "alex", role: "OWNER" },
      { user: "priya", role: "ADMIN" },
      { user: "diego", role: "MEMBER" },
    ],
    boards: [
      {
        key: "features",
        name: { en: "Feature requests", pt: "Pedidos de funcionalidade", es: "Solicitudes de funciones" },
        slug: "features",
        description: {
          en: "Ideas to make Orbitly better. Vote for what matters to you.",
          pt: "Ideias para melhorar o Orbitly. Vote no que importa para você.",
          es: "Ideas para mejorar Orbitly. Vota por lo que te importa.",
        },
        isPublic: true,
      },
      {
        key: "bugs",
        name: { en: "Bug reports", pt: "Relatos de bugs", es: "Reportes de errores" },
        slug: "bugs",
        description: {
          en: "Something not working? Tell us here.",
          pt: "Algo não funciona? Conte para nós aqui.",
          es: "¿Algo no funciona? Cuéntanos aquí.",
        },
        isPublic: true,
      },
      {
        key: "internal",
        name: { en: "Internal ideas", pt: "Ideias internas", es: "Ideas internas" },
        slug: "internal",
        description: {
          en: "Team-only board. Not shown on the public portal.",
          pt: "Quadro só da equipe. Não aparece no portal público.",
          es: "Tablero solo del equipo. No aparece en el portal público.",
        },
        isPublic: false,
      },
    ],
    posts: [
      {
        key: "csv",
        board: "features",
        title: { en: "Export reports to CSV and Excel", pt: "Exportar relatórios para CSV e Excel", es: "Exportar informes a CSV y Excel" },
        body: {
          en: "Our finance team rebuilds every chart in a spreadsheet at month end. A one-click export would save hours.",
          pt: "Nosso financeiro refaz todos os gráficos numa planilha no fim do mês. Exportar com um clique pouparia horas.",
          es: "Nuestro equipo de finanzas rehace cada gráfico en una hoja de cálculo a fin de mes. Exportar con un clic ahorraría horas.",
        },
        status: "IN_PROGRESS",
        author: "Jordan (customer)",
        votes: 48,
        ageHours: 24 * 21,
        comments: [
          {
            author: "Priya Shah",
            body: {
              en: "We started on this. CSV ships first, Excel right after.",
              pt: "Começamos. O CSV sai primeiro e o Excel logo depois.",
              es: "Ya empezamos. Primero sale CSV y luego Excel.",
            },
            ageHours: 24 * 3,
          },
          {
            author: "Alex Morgan",
            body: {
              en: "Three enterprise renewals mention this. Keep it at the top.",
              pt: "Três renovações enterprise citam isso. Manter no topo.",
              es: "Tres renovaciones enterprise lo mencionan. Mantenerlo arriba.",
            },
            internal: true,
            ageHours: 24 * 2,
          },
        ],
      },
      {
        key: "sso",
        board: "features",
        title: { en: "Single sign-on with Google and Microsoft", pt: "Login único com Google e Microsoft", es: "Inicio de sesión único con Google y Microsoft" },
        body: {
          en: "Our IT policy requires SSO for every tool we buy.",
          pt: "Nossa política de TI exige SSO em toda ferramenta que contratamos.",
          es: "Nuestra política de TI exige SSO en cada herramienta que compramos.",
        },
        status: "PLANNED",
        author: "Taylor (customer)",
        votes: 36,
        ageHours: 24 * 30,
        comments: [],
      },
      {
        key: "dark",
        board: "features",
        title: { en: "Dark mode", pt: "Modo escuro", es: "Modo oscuro" },
        body: {
          en: "Easier on the eyes during late reviews.",
          pt: "Cansa menos a vista nas revisões à noite.",
          es: "Cansa menos la vista en las revisiones nocturnas.",
        },
        status: "DONE",
        author: "Sam (customer)",
        votes: 29,
        ageHours: 24 * 60,
        comments: [
          {
            author: "Priya Shah",
            body: { en: "Shipped in version 2.4. Thanks for asking!", pt: "Lançado na versão 2.4. Obrigada pelo pedido!", es: "Lanzado en la versión 2.4. ¡Gracias por pedirlo!" },
            ageHours: 24 * 10,
          },
        ],
      },
      {
        key: "slack",
        board: "features",
        title: { en: "Weekly summary in Slack", pt: "Resumo semanal no Slack", es: "Resumen semanal en Slack" },
        body: {
          en: "Post MRR, churn and new customers to a Slack channel every Monday.",
          pt: "Postar MRR, churn e clientes novos num canal do Slack toda segunda.",
          es: "Publicar MRR, churn y clientes nuevos en un canal de Slack cada lunes.",
        },
        status: "OPEN",
        author: "Diego Ramos",
        votes: 14,
        ageHours: 30,
        comments: [],
      },
      {
        key: "pt",
        board: "features",
        title: { en: "Portuguese and Spanish interface", pt: "Interface em português e espanhol", es: "Interfaz en portugués y español" },
        body: {
          en: "Half of our team works in Brazil and Mexico.",
          pt: "Metade da nossa equipe trabalha no Brasil e no México.",
          es: "La mitad de nuestro equipo trabaja en Brasil y México.",
        },
        status: "PLANNED",
        author: "Lucía (customer)",
        votes: 22,
        ageHours: 24 * 8,
        comments: [],
      },
      {
        key: "api",
        board: "features",
        title: { en: "Public API with webhooks", pt: "API pública com webhooks", es: "API pública con webhooks" },
        body: {
          en: "We want to push new subscriptions into our CRM automatically.",
          pt: "Queremos mandar novas assinaturas para o nosso CRM automaticamente.",
          es: "Queremos enviar nuevas suscripciones a nuestro CRM automáticamente.",
        },
        status: "OPEN",
        author: "Chris (customer)",
        votes: 9,
        ageHours: 6,
        comments: [],
      },
      {
        key: "goals",
        board: "features",
        title: { en: "Revenue goals per quarter", pt: "Metas de receita por trimestre", es: "Metas de ingresos por trimestre" },
        body: {
          en: "Show a target line on the MRR chart.",
          pt: "Mostrar uma linha de meta no gráfico de MRR.",
          es: "Mostrar una línea de meta en el gráfico de MRR.",
        },
        status: "OPEN",
        author: "Alex Morgan",
        votes: 5,
        ageHours: 24 * 4,
        comments: [],
      },
      {
        key: "timezone",
        board: "bugs",
        title: { en: "Dates off by one day in some time zones", pt: "Datas com um dia de diferença em alguns fusos", es: "Fechas con un día de diferencia en algunas zonas horarias" },
        body: {
          en: "Invoices created late in the evening show the next day in São Paulo.",
          pt: "Faturas criadas tarde da noite aparecem no dia seguinte em São Paulo.",
          es: "Las facturas creadas tarde por la noche aparecen al día siguiente en São Paulo.",
        },
        status: "IN_PROGRESS",
        author: "Renata (customer)",
        votes: 11,
        ageHours: 48,
        comments: [
          {
            author: "Diego Ramos",
            body: {
              en: "Reproduced. We store UTC but format with the server time zone.",
              pt: "Reproduzido. Guardamos em UTC, mas formatamos com o fuso do servidor.",
              es: "Reproducido. Guardamos en UTC pero formateamos con la zona del servidor.",
            },
            internal: true,
            ageHours: 20,
          },
        ],
      },
      {
        key: "safari",
        board: "bugs",
        title: { en: "Chart tooltip flickers on Safari", pt: "Tooltip do gráfico pisca no Safari", es: "El tooltip del gráfico parpadea en Safari" },
        body: { en: "Only on macOS Safari 18.", pt: "Só no Safari 18 do macOS.", es: "Solo en Safari 18 de macOS." },
        status: "DONE",
        author: "Noah (customer)",
        votes: 4,
        ageHours: 24 * 15,
        comments: [],
      },
      {
        key: "duplicate",
        board: "bugs",
        title: { en: "CSV import creates duplicate customers", pt: "Importar CSV cria clientes duplicados", es: "Importar CSV crea clientes duplicados" },
        body: {
          en: "Importing the same file twice doubles every row.",
          pt: "Importar o mesmo arquivo duas vezes duplica todas as linhas.",
          es: "Importar el mismo archivo dos veces duplica todas las filas.",
        },
        status: "CLOSED",
        author: "Ava (customer)",
        votes: 2,
        ageHours: 24 * 40,
        comments: [],
      },
      {
        key: "onboarding",
        board: "internal",
        title: { en: "Guided onboarding checklist", pt: "Checklist guiado de primeiros passos", es: "Checklist guiado de primeros pasos" },
        body: {
          en: "New accounts that connect billing in week one churn half as much.",
          pt: "Contas novas que conectam a cobrança na primeira semana cancelam metade.",
          es: "Las cuentas nuevas que conectan la facturación en la primera semana cancelan la mitad.",
        },
        status: "PLANNED",
        author: "Priya Shah",
        votes: 3,
        ageHours: 24 * 5,
        comments: [],
      },
    ],
  },
  {
    name: "Lumen Labs",
    slug: "lumen-labs",
    plan: "FREE",
    members: [{ user: "mia", role: "OWNER" }],
    boards: [
      {
        key: "feedback",
        name: { en: "Feedback", pt: "Feedback", es: "Comentarios" },
        slug: "feedback",
        description: { en: "Tell us what to build next.", pt: "Diga o que devemos criar.", es: "Dinos qué construir." },
        isPublic: true,
      },
    ],
    posts: [
      {
        key: "mobile",
        board: "feedback",
        title: { en: "Mobile app", pt: "Aplicativo para celular", es: "Aplicación móvil" },
        body: { en: "", pt: "", es: "" },
        status: "OPEN",
        author: "Mia Chen",
        votes: 7,
        ageHours: 72,
        comments: [],
      },
    ],
  },
];
