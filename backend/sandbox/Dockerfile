# Image used to run students' code in isolation (one throwaway container per run).
# Build once:   docker build -t sarathi-runner backend/sandbox
#
# It only contains language toolchains. The security limits (no network, memory/CPU/process
# caps, read-only filesystem, no Linux capabilities) are applied when each container starts;
# see backend/services/sandboxRunner.js.

# Small Debian base: pinned major version so every machine builds the same toolchains
FROM debian:bookworm-slim

# Python 3.11, Node.js 18, OpenJDK 17 and g++ 12, plus coreutils for `timeout`.
# --no-install-recommends and deleting the apt lists keep the image smaller.
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      python3 nodejs openjdk-17-jdk-headless g++ coreutils \
 && rm -rf /var/lib/apt/lists/*

# Never run student code as root: a dedicated, unprivileged user with no login shell
RUN useradd --uid 10001 --create-home --shell /usr/sbin/nologin runner
USER runner

# The submission's files are mounted here for each run
WORKDIR /code
