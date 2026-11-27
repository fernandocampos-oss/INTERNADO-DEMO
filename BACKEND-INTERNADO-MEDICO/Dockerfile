FROM node:18-slim

# Instala dependencias requeridas
WORKDIR /opt/oracle
RUN apt-get update && apt-get install -y libaio1 wget unzip && rm -rf /var/lib/apt/lists/*

# Oracle Instant Client
RUN wget https://download.oracle.com/otn_software/linux/instantclient/instantclient-basiclite-linuxx64.zip && \
    unzip instantclient-basiclite-linuxx64.zip && \
    rm -f instantclient-basiclite-linuxx64.zip && \
    cd /opt/oracle/instantclient* && \
    rm -f *jdbc* *occi* *mysql* *README *jar uidrvci genezi adrci && \
    echo /opt/oracle/instantclient* > /etc/ld.so.conf.d/oracle-instantclient.conf && \
    ldconfig

WORKDIR /app
COPY package*.json ./
RUN npm ci
RUN npm install -g typescript@4.9.5

COPY . .

RUN tsc --project tsconfig.json --rootDir src --outDir dist

EXPOSE 3000
CMD ["node", "dist/index.js"]
