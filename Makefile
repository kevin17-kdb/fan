merge.so: engine.cpp
	$(CXX) -shared -fPIC -O3 -std=c++20 -Wall -Wextra -pedantic $< -o $@
run: merge.so
	python3 server.py
test: merge.so
	python3 -m unittest discover -s tests
bench: merge.so
	python3 bench.py
.PHONY: run test bench
