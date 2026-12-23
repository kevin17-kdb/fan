FROM gcc:14 AS build
WORKDIR /src
COPY engine.cpp Makefile ./
RUN make
FROM python:3.12-slim
WORKDIR /app
COPY --from=build /src/merge.so .
COPY core.py server.py ./
COPY web ./web
RUN mkdir /data && chown 10001 /data
USER 10001
ENV BRANCH_DB=/data/room.sqlite HOST=0.0.0.0
VOLUME /data
EXPOSE 8080
CMD ["python","server.py"]
