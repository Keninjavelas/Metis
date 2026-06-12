# Metis Benchmark Corpus

This corpus contains 20 realistic, ambiguous, and varied business requirements used to test and calibrate the Metis platform. The goal is to ensure the Architecture Agent and other agents can handle different industries, scale profiles, and compliance requirements.

## FinTech / Payments

1. "Build a PCI-compliant digital payments platform serving 5 million users on AWS with 99.95% uptime. Needs to handle real-time fraud detection."
2. "Design a cross-border remittance system supporting 15 currencies. Must integrate with legacy banking mainframes via SFTP while providing a modern REST API to mobile clients."
3. "Create a cryptocurrency wallet backend supporting Bitcoin and Ethereum. Must include cold-storage multi-sig workflows and sub-second transaction broadcasting."
4. "We need a stock trading execution engine for retail investors. Must support 50,000 concurrent websocket connections for live ticker data and ensure strict FIFO ordering of trades."

## Healthcare

5. "Build a HIPAA-compliant patient portal for 500 hospitals across the US. Must allow patients to view lab results securely and book appointments."
6. "Design an IoT data ingestion platform for wearable medical devices. Needs to process continuous heart rate data for 100,000 patients and trigger emergency alerts if anomalies are detected."
7. "Create an AI-assisted radiology imaging database. Must store 50TB of DICOM images per month securely and allow doctors to query historical records with sub-second latency."
8. "Develop a telemedicine video consultation platform. Needs end-to-end encryption, integration with insurance claims systems, and fallback mechanisms for poor internet connections."

## E-Commerce & Retail

9. "Build an online marketplace supporting 50,000 concurrent users. Must handle Black Friday traffic spikes without going down, specifically isolating the checkout service from the browse service."
10. "Design a global inventory synchronization system for a retailer with 2,000 physical stores and an online presence. Must ensure eventual consistency is resolved within 5 minutes to prevent overselling."
11. "Create a personalized recommendation engine for an e-commerce site with 10 million SKUs. Needs to update recommendations in real-time based on user clickstreams."
12. "Build a headless commerce backend serving a Next.js frontend and native iOS app. Needs lightning-fast product catalog queries and robust webhook integrations for third-party logistics (3PL)."

## Enterprise SaaS

13. "Build a B2B CRM platform for enterprise customers. Must support strict multi-tenancy, Role-Based Access Control (RBAC), and Single Sign-On (SAML/OIDC) for Fortune 500 clients."
14. "Design a distributed document collaboration tool similar to Google Docs. Needs Operational Transformation (OT) or CRDTs to resolve conflicting edits in real-time."
15. "Create an automated marketing email platform. Must reliably dispatch 10 million emails per day, track open/click rates asynchronously, and automatically handle bounces/spam complaints."
16. "Develop a workforce management scheduling system. Needs to solve complex constraint algorithms for employee shifts while keeping the UI responsive."

## Data Platforms & Internal Systems

17. "Build a real-time analytics platform processing 10 million events per minute. Needs to aggregate data into dashboards for business analysts while retaining raw data in a data lake."
18. "Design a central identity and authentication broker for a corporate intranet with 30 legacy applications. Must seamlessly upgrade users from LDAP to modern OAuth2."
19. "Create a global content delivery and caching architecture for a streaming video service. Needs to minimize origin server load and reduce latency for users in remote regions."
20. "Build an internal developer platform (IDP). Needs to automate the provisioning of AWS infrastructure using GitOps principles and provide a self-service catalog for engineers."
