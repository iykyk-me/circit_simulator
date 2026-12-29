from machine import Pin, PWM
import time

# M05. 서보모터 스마트 도어 (D13, 50Hz PWM)
servo = PWM(Pin(13), freq=50)

def set_angle(angle):
    angle = max(0, min(180, angle))
    duty = int(26 + (angle / 180) * (128 - 26))
    servo.duty(duty)

DOOR_CLOSE = 15
DOOR_OPEN = 100

print("스마트 도어 테스트 시작")
for _ in range(3):
    print("문 열림:", DOOR_OPEN, "도")
    set_angle(DOOR_OPEN)
    time.sleep(1.5)

    print("문 닫힘:", DOOR_CLOSE, "도")
    set_angle(DOOR_CLOSE)
    time.sleep(1.5)

print("테스트 종료")
