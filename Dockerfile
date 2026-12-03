# The studio with everything it needs: Node, Claude Code, Chrome for rendering, and the
# Python tools (Kokoro for narration, Manim, and optionally Blender and voice cloning).
#
#   docker compose up -d        then open http://localhost:4600
#
# What is installed is chosen with build arguments, set in .env (see .env.example).

FROM node:22-bookworm-slim AS node

FROM ubuntu:24.04

# Node 22, taken from the official image.
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
    && ln -s ../lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx

# Python 3.12 for Kokoro, Manim and voice cloning, what Chrome needs to draw frames,
# what Manim is built with, fonts, and what Blender loads.
ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends \
      ca-certificates curl git ffmpeg espeak-ng \
      python3 python3-venv python3-dev \
      build-essential pkg-config libcairo2-dev libpango1.0-dev \
      libnss3 libdbus-1-3 libatk1.0-0t64 libgbm1 libasound2t64 libxrandr2 libxkbcommon0 libxfixes3 \
      libxcomposite1 libxdamage1 libatk-bridge2.0-0t64 libpango-1.0-0 libcairo2 libcups2t64 \
      libgl1 libegl1 libxi6 libxxf86vm1 libxrender1 libsm6 libice6 \
      fonts-noto-core fonts-noto-color-emoji fonts-liberation \
    && rm -rf /var/lib/apt/lists/*

# LaTeX, so Manim typesets equations. Large, so only when asked for.
ARG INSTALL_LATEX=0
RUN if [ "$INSTALL_LATEX" = "1" ]; then \
      apt-get update && apt-get install -y --no-install-recommends \
        texlive-latex-base texlive-latex-extra texlive-fonts-recommended texlive-science dvisvgm \
      && rm -rf /var/lib/apt/lists/*; \
    fi

# Blender's Python module needs Python 3.13 exactly, which Ubuntu 24.04 does not carry, so uv fetches it.
ARG INSTALL_BLENDER=0
ENV UV_PYTHON_INSTALL_DIR=/opt/python
RUN if [ "$INSTALL_BLENDER" = "1" ]; then \
      python3 -m venv /opt/uv && /opt/uv/bin/pip install --no-cache-dir uv \
      && /opt/uv/bin/uv python install 3.13 \
      && ln -s "$(/opt/uv/bin/uv python find 3.13)" /usr/local/bin/python3.13; \
    fi

# Claude Code, which does the planning and writes the scenes. You sign in after the first start.
RUN npm install -g @anthropic-ai/claude-code && npm cache clean --force && claude --version

# The studio runs as an ordinary user (Ubuntu's built-in one, renamed).
RUN usermod -l studio -d /home/studio -m ubuntu && groupmod -n studio ubuntu \
    && mkdir -p /app /workspace /home/studio/.claude \
    && chown studio:studio /app /workspace /home/studio/.claude
USER studio
WORKDIR /app
ENV CLAUDE_CONFIG_DIR=/home/studio/.claude \
    DISABLE_AUTOUPDATER=1 \
    PIP_NO_CACHE_DIR=1

# The Python tools first: they are the slow part, and only change when these two folders do.
COPY --chown=studio:studio scripts ./scripts
COPY --chown=studio:studio python ./python

ARG INSTALL_VOICE=1
RUN if [ "$INSTALL_VOICE" = "1" ]; then node scripts/setup-voice.mjs; fi

ARG INSTALL_LANGUAGES=""
RUN if [ "$INSTALL_VOICE" = "1" ] && [ -n "$INSTALL_LANGUAGES" ]; then node scripts/setup-languages.mjs $INSTALL_LANGUAGES; fi

ARG INSTALL_CLONE=0
RUN if [ "$INSTALL_VOICE" = "1" ] && [ "$INSTALL_CLONE" = "1" ]; then node scripts/setup-clone.mjs; fi

ARG INSTALL_CHATTERBOX=0
RUN if [ "$INSTALL_CHATTERBOX" = "1" ]; then node scripts/setup-chatterbox.mjs; fi

ARG INSTALL_MANIM=1
RUN if [ "$INSTALL_MANIM" = "1" ]; then node scripts/setup-manim.mjs; fi

RUN if [ "$INSTALL_BLENDER" = "1" ]; then node scripts/setup-blender.mjs; fi

# The studio itself, and the Chrome that Remotion renders with.
COPY --chown=studio:studio package.json package-lock.json ./
COPY --chown=studio:studio packages ./packages
RUN npm ci && node -e "import('@remotion/renderer').then((r) => r.ensureBrowser())" && npm cache clean --force

COPY --chown=studio:studio . .

# Inside a container the studio listens on every address; Docker publishes it on localhost only.
ENV STUDIO_HOST=0.0.0.0 \
    STUDIO_PORT=4600 \
    STUDIO_WORKSPACE=/workspace
EXPOSE 4600
VOLUME ["/workspace", "/home/studio/.claude"]

CMD ["node", "node_modules/tsx/dist/cli.mjs", "packages/cli/src/studio.ts", "--no-open"]
