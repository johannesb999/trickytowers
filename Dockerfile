FROM nginx:alpine

# Only the files the browser needs, so nothing else from the repository
# (Dockerfile, package.json, .github, ...) ends up publicly served.
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY index.html /usr/share/nginx/html/
COPY assets /usr/share/nginx/html/assets
COPY src /usr/share/nginx/html/src
COPY styles /usr/share/nginx/html/styles

# Cloudflare lets browsers keep scripts and styles for hours. A folder named
# after their content gives every release new addresses, so a returning visitor
# never gets a mix of old and new files.
RUN cd /usr/share/nginx/html \
 && hash=$(find src styles -type f | sort | xargs cat | md5sum | cut -c1-10) \
 && mkdir -p "v/$hash" \
 && mv src styles "v/$hash/" \
 && sed -i "s#\"src/main.js\"#\"v/$hash/src/main.js\"#; s#\"styles/main.css\"#\"v/$hash/styles/main.css\"#" index.html \
 && grep -q "v/$hash/src/main.js" index.html \
 && grep -q "v/$hash/styles/main.css" index.html

EXPOSE 80
