from machine import Pin
import dht
import time

# M06. DHT11 온습도 모니터링 (D14)
sensor = dht.DHT11(Pin(14))

print("DHT11 온습도 측정 시작 (2초 간격)")
while True:
    try:
        sensor.measure()
        temp = sensor.temperature()
        humi = sensor.humidity()
        print("온도:", temp, "°C  |  습도:", humi, "%")
    except OSError as e:
        print("센서 읽기 재시도 중...", e)
    time.sleep(2)
