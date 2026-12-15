{{/* The release's full name, cut to fit Kubernetes' 63-character names with a suffix. */}}
{{- define "purratrix.fullname" -}}
{{- if contains .Chart.Name .Release.Name -}}
{{- .Release.Name | trunc 50 | trimSuffix "-" -}}
{{- else -}}
{{- printf "%s-%s" .Release.Name .Chart.Name | trunc 50 | trimSuffix "-" -}}
{{- end -}}
{{- end -}}

{{/* Labels on everything the chart makes. */}}
{{- define "purratrix.labels" -}}
app.kubernetes.io/name: {{ .Chart.Name }}
app.kubernetes.io/instance: {{ .Release.Name }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
helm.sh/chart: {{ printf "%s-%s" .Chart.Name .Chart.Version }}
{{- end -}}

{{/* The labels that pick one component's pods. Call with (dict "root" $ "component" "api"). */}}
{{- define "purratrix.selector" -}}
app.kubernetes.io/name: {{ .root.Chart.Name }}
app.kubernetes.io/instance: {{ .root.Release.Name }}
app.kubernetes.io/component: {{ .component }}
{{- end -}}

{{- define "purratrix.serviceAccountName" -}}
{{- if .Values.serviceAccount.create -}}
{{- default (include "purratrix.fullname" .) .Values.serviceAccount.name -}}
{{- else -}}
{{- default "default" .Values.serviceAccount.name -}}
{{- end -}}
{{- end -}}

{{/* An image reference, failing with a clear message when it isn't set. Call with (dict "image" .Values.image.api "name" "image.api"). */}}
{{- define "purratrix.image" -}}
{{- $repo := required (printf "Set %s.repository: Purratrix has no public images, so build and push your own (docs/kubernetes.md#images)" .name) .image.repository -}}
{{- $tag := required (printf "Set %s.tag" .name) .image.tag -}}
{{- printf "%s:%s" $repo $tag -}}
{{- end -}}

{{/* The host name people use, from publicUrl, without a port: Ingress and HTTPRoute hosts take none. */}}
{{- define "purratrix.host" -}}
{{- (urlParse (required "Set publicUrl, such as https://roadmaps.example.org" .Values.publicUrl)).hostname -}}
{{- end -}}

{{/*
The API's settings, the same for the API, the worker and the migration job. Plain values are set here; secrets come from existingSecret, so a
change to either reaches every pod on the next rollout.
*/}}
{{- define "purratrix.apiEnv" -}}
- name: NODE_ENV
  value: production
- name: PUBLIC_URL
  value: {{ required "Set publicUrl" .Values.publicUrl | trimSuffix "/" | quote }}
- name: SITE_TIME_ZONE
  value: {{ .Values.siteTimeZone | quote }}
- name: TRUST_PROXY_HOPS
  value: {{ .Values.trustProxyHops | quote }}
- name: COOKIE_SECURE
  value: {{ hasPrefix "https://" .Values.publicUrl | quote }}
- name: LOG_LEVEL
  value: {{ .Values.logLevel | quote }}
- name: OIDC_ISSUER
  value: {{ required "Set oidc.issuer, the issuer browsers see" .Values.oidc.issuer | quote }}
{{- with .Values.oidc.internalIssuer }}
- name: OIDC_INTERNAL_ISSUER
  value: {{ . | quote }}
{{- end }}
- name: OIDC_CLIENT_ID
  value: {{ .Values.oidc.clientId | quote }}
- name: OIDC_ROLES_CLAIM
  value: {{ .Values.oidc.rolesClaim | quote }}
- name: OIDC_TRUST_EMAIL
  value: {{ .Values.oidc.trustEmail | quote }}
{{- if .Values.worker.enabled }}
- name: AI_WORKER
  value: "false"
{{- end }}
{{- range $k, $v := .Values.env }}
- name: {{ $k }}
  value: {{ $v | toString | quote }}
{{- end }}
{{- end -}}

{{- define "purratrix.secretEnv" -}}
- secretRef:
    name: {{ required "Set existingSecret: the Secret with DATABASE_URL, REDIS_URL, SESSION_SECRET, ID_ENCRYPTION_KEYS and OIDC_CLIENT_SECRET" .Values.existingSecret }}
{{- end -}}

{{/* The pod-level hardening every pod gets: the images run as the unprivileged `node` user (1000). */}}
{{- define "purratrix.podSecurity" -}}
automountServiceAccountToken: {{ .Values.serviceAccount.automount }}
securityContext:
  runAsNonRoot: true
  runAsUser: 1000
  runAsGroup: 1000
  seccompProfile:
    type: RuntimeDefault
{{- end -}}

{{/* The container-level hardening: nothing is written outside the emptyDir mounts, and no capability is kept. */}}
{{- define "purratrix.containerSecurity" -}}
securityContext:
  allowPrivilegeEscalation: false
  readOnlyRootFilesystem: true
  capabilities:
    drop: [ALL]
{{- end -}}

{{/* Native sidecars for the pods that reach the database: init containers that keep running, so they start first and stop last. */}}
{{- define "purratrix.sidecars" -}}
{{- $list := list -}}
{{- range .Values.sidecars -}}
{{- $list = append $list (merge (dict "restartPolicy" "Always") .) -}}
{{- end -}}
initContainers:
{{ toYaml $list | indent 2 }}
{{- end -}}
