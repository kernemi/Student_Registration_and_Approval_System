# Component diagram — ball and socket

Source for the report's UML component diagram. The rendered image retained for
the slides is `UniFlow_UML_Component_Diagram.png`; this Mermaid file is the
version-controlled source and the tables in [`interfaces.md`](./interfaces.md)
give the exact signatures.

**Notation.** A circle `○` is a **provided** interface (ball/lollipop). A
hexagon labelled `⊂` is a **required** interface (socket). A dotted edge is an
assembly connector: the ball fits the socket. Solid edges attach a component to
its ball or socket.

```mermaid
flowchart LR
  subgraph Edge["Edge / composition root"]
    Portal["«component» UniFlow Portal"]
    Gateway["«component» Nginx Gateway"]
    DS["«component» @uniflow/design-system"]
  end

  subgraph Services["Deployable services"]
    Auth["«component» Auth"]
    Apps["«component» Applications"]
    Docs["«component» Documents"]
    Pay["«component» Payments"]
    Notify["«component» Notifications"]
    Reports["«component» Reports"]
  end

  subgraph Shared["Shared libraries"]
    MW["«component» @uniflow/auth-middleware"]
  end

  subgraph Infra["Infrastructure / reused components"]
    PG[("PostgreSQL")]
    Redis[("Redis Pub/Sub")]
    MinIO[("MinIO S3")]
    MailHog["MailHog SMTP"]
  end

  subgraph Provided["Provided interfaces — balls"]
    IProxy(("○ Reverse proxy /api/*"))
    IAuthRest(("○ Auth REST"))
    IAppsRest(("○ Applications REST"))
    IDocsRest(("○ Documents REST"))
    IPayRest(("○ Fees + payment REST"))
    INotifyRest(("○ Notification REST"))
    IReportRest(("○ Report REST"))
    IDS(("○ UI components"))
    IMW(("○ requireAuth / requireRole"))
    ICompleted(("○ payment.completed"))
    IReviewed(("○ application.reviewed"))
    IS3(("○ S3 object storage"))
    ISMTP(("○ SMTP sink"))
    ISchema(("○ service schemas"))
  end

  subgraph Required["Required interfaces — sockets"]
    SProxy{{"⊂ same-origin /api"}}
    SAuthRest{{"⊂ Auth REST"}}
    SAppsRest{{"⊂ Applications REST"}}
    SDocsRest{{"⊂ Documents REST"}}
    SPayRest{{"⊂ Fees + payment REST"}}
    SNotifyRest{{"⊂ Notification REST"}}
    SReportRest{{"⊂ Report REST"}}
    SDS{{"⊂ UI components"}}
    SMWApps{{"⊂ token verification"}}
    SMWDocs{{"⊂ token verification"}}
    SMWPay{{"⊂ token verification"}}
    SMWNotify{{"⊂ token verification"}}
    SMWReports{{"⊂ token verification"}}
    SCompletedApps{{"⊂ payment.completed"}}
    SCompletedNotify{{"⊂ payment.completed"}}
    SReviewed{{"⊂ application.reviewed"}}
    SS3{{"⊂ S3 object storage"}}
    SSMTP{{"⊂ SMTP sink"}}
    SPGAuth{{"⊂ auth schema"}}
    SPGApps{{"⊂ applications schema"}}
    SPGDocs{{"⊂ documents rows"}}
    SPGPay{{"⊂ payments schema"}}
    SPGNotify{{"⊂ notifications schema"}}
    SPGReports{{"⊂ read-only report grant"}}
  end

  %% Synchronous gateway-mediated composition
  Gateway --- IProxy
  IProxy -.-> SProxy
  SProxy --- Portal
  Auth --- IAuthRest
  IAuthRest -.-> SAuthRest
  SAuthRest --- Gateway
  Apps --- IAppsRest
  IAppsRest -.-> SAppsRest
  SAppsRest --- Gateway
  Docs --- IDocsRest
  IDocsRest -.-> SDocsRest
  SDocsRest --- Gateway
  Pay --- IPayRest
  IPayRest -.-> SPayRest
  SPayRest --- Gateway
  Notify --- INotifyRest
  INotifyRest -.-> SNotifyRest
  SNotifyRest --- Gateway
  Reports --- IReportRest
  IReportRest -.-> SReportRest
  SReportRest --- Gateway

  %% Hierarchical UI composition
  DS --- IDS
  IDS -.-> SDS
  SDS --- Portal

  %% Shared security library
  Auth --- IMW
  MW --- IMW
  IMW -.-> SMWApps
  IMW -.-> SMWDocs
  IMW -.-> SMWPay
  IMW -.-> SMWNotify
  IMW -.-> SMWReports
  SMWApps --- Apps
  SMWDocs --- Docs
  SMWPay --- Pay
  SMWNotify --- Notify
  SMWReports --- Reports

  %% Event-driven composition
  Pay --- ICompleted
  ICompleted -.-> SCompletedApps
  ICompleted -.-> SCompletedNotify
  SCompletedApps --- Apps
  SCompletedNotify --- Notify
  Apps --- IReviewed
  IReviewed -.-> SReviewed
  SReviewed --- Notify
  ICompleted --- Redis
  IReviewed --- Redis

  %% Infrastructure reuse
  MinIO --- IS3
  IS3 -.-> SS3
  SS3 --- Docs
  MailHog --- ISMTP
  ISMTP -.-> SSMTP
  SSMTP --- Notify
  PG --- ISchema
  ISchema -.-> SPGAuth
  ISchema -.-> SPGApps
  ISchema -.-> SPGDocs
  ISchema -.-> SPGPay
  ISchema -.-> SPGNotify
  ISchema -.-> SPGReports
  SPGAuth --- Auth
  SPGApps --- Apps
  SPGDocs --- Docs
  SPGPay --- Pay
  SPGNotify --- Notify
  SPGReports --- Reports

  classDef ball fill:#dff,stroke:#036,stroke-width:2px;
  classDef socket fill:#fff4d6,stroke:#a60,stroke-width:2px;
  class IProxy,IAuthRest,IAppsRest,IDocsRest,IPayRest,INotifyRest,IReportRest,IDS,IMW,ICompleted,IReviewed,IS3,ISMTP,ISchema ball;
  class SProxy,SAuthRest,SAppsRest,SDocsRest,SPayRest,SNotifyRest,SReportRest,SDS,SMWApps,SMWDocs,SMWPay,SMWNotify,SMWReports,SCompletedApps,SCompletedNotify,SReviewed,SS3,SSMTP,SPGAuth,SPGApps,SPGDocs,SPGPay,SPGNotify,SPGReports socket;
```

## What the diagram shows

- **Hierarchical composition** — the portal is the UI composition root: it
  requires the gateway's same-origin REST surface and the design-system
  components; each service composes persistence, security and infrastructure
  below it.
- **Event-driven composition** — Payments provides `payment.completed` and
  Applications provides `application.reviewed`; Redis carries both events to
  their subscribers. Publisher and consumers know only the AsyncAPI payload,
  not each other's location.
- **Mediated integration** — every synchronous arrow from the portal passes
  through the Nginx gateway. Services are never called directly by the portal.
- **Loose coupling and independent failure** — a missing upstream makes the
  gateway return the shared `502 SERVICE_UNAVAILABLE` JSON; the portal shows its
  degradation banner instead of crashing.

See [`interfaces.md`](./interfaces.md) for the route-level provided/required
table and [`deployment-diagram.md`](./deployment-diagram.md) for the runtime
topology.



