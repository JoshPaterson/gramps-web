FROM node:22-trixie
RUN apt-get update && apt-get install -y --no-install-recommends python3-numpy python3-scipy && rm -rf /var/lib/apt/lists/*
WORKDIR /everyone
COPY package.json *.sh ./
COPY scripts scripts
RUN npm install --no-audit --no-fund && for p in grow relax;do g++ -O3 -ffast-math -fopenmp -std=c++17 -o $p scripts/$p.cpp || exit 1; done && chmod +x *.sh
ENV PY=python3
CMD ["nice", "-n", "15", "./watch.sh"]
