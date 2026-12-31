FROM node:22-trixie
RUN apt-get update && apt-get install -y --no-install-recommends python3-numpy python3-scipy && rm -rf /var/lib/apt/lists/*
WORKDIR /everyone
COPY package.json *.sh ./
COPY scripts scripts
RUN npm install --no-audit --no-fund && g++ -O3 -fopenmp -std=c++17 -o grow scripts/grow.cpp && chmod +x *.sh
ENV PY=python3
CMD ["nice", "-n", "15", "./watch.sh"]
