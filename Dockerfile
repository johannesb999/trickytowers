FROM nginx:alpine

# Only the files the browser needs, so nothing else from the repository
# (Dockerfile, package.json, .github, ...) ends up publicly served.
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY index.html /usr/share/nginx/html/
COPY assets /usr/share/nginx/html/assets
COPY src /usr/share/nginx/html/src
COPY styles /usr/share/nginx/html/styles

EXPOSE 80
