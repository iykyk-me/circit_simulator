import time
import os

# M01. ESP32 MicroPython 연결 테스트
info = os.uname()
print("=== 피코 클래스 AIoT 스마트홈 시작 ===")
print("보드 정보:", info.machine)
print("MicroPython 버전:", info.release)

for i in range(1, 4):
    print("스마트홈 준비 카운트:", i)
    time.sleep(0.5)

print("준비 완료! 다음 모듈로 이동해 보세요.")
