"""
GitOps Generator (Pillar 3 - Portability Expansion)

Generates ArgoCD Application manifests (`argocd-app.yaml`) and Kubernetes 
deployment manifests alongside generated Terraform modules.
"""

from typing import Dict, Any, List


class GitOpsGenerator:
    """
    Synthesizes ArgoCD Application and Kube manifests for GitOps synchronization.
    """

    @staticmethod
    def generate_argocd_app(
        project_name: str,
        repo_url: str = "https://github.com/my-org/my-infra.git",
        target_revision: str = "HEAD",
        destination_namespace: str = "default"
    ) -> str:
        """Generates structured argocd-app.yaml manifest."""
        clean_name = project_name.lower().replace(" ", "-")
        return f"""apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: {clean_name}-app
  namespace: argocd
  finalizers:
    - resources-finalizer.argocd.argoproj.io
spec:
  project: default
  source:
    repoURL: '{repo_url}'
    targetRevision: {target_revision}
    path: 'k8s/{clean_name}'
  destination:
    server: 'https://kubernetes.default.svc'
    namespace: {destination_namespace}
  syncPolicy:
    automated:
      prune: true
      selfHeal: true
    syncOptions:
      - CreateNamespace=true
"""

    @classmethod
    def generate_k8s_deployment(cls, service_name: str, image: str = "nginx:latest") -> str:
        """Generates standard Kubernetes deployment and service manifest."""
        clean_svc = service_name.lower().replace(" ", "-")
        return f"""apiVersion: apps/v1
kind: Deployment
metadata:
  name: {clean_svc}
  labels:
    app: {clean_svc}
spec:
  replicas: 2
  selector:
    matchLabels:
      app: {clean_svc}
  template:
    metadata:
      labels:
        app: {clean_svc}
    spec:
      containers:
      - name: {clean_svc}
        image: {image}
        ports:
        - containerPort: 8080
---
apiVersion: v1
kind: Service
metadata:
  name: {clean_svc}-service
spec:
  type: ClusterIP
  selector:
    app: {clean_svc}
  ports:
  - port: 80
    targetPort: 8080
"""
