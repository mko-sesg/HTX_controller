//% color=#2266B3 icon="\uf11b" block="HTX_controller"
//% groups=['Radio', 'Tilt control', 'Sensors', 'Receiver']
namespace HTX_controller {
    let mode = 0
    let active = false
    let radioGroup = -1
    let pendingNeutralPackets = 0
    let maxSpeed = 60
    let deadZone = 10
    let maxTilt = 35
    let interval = 50
    let timeout = 300
    let lastSignal = 0
    let received = false
    let pitchSign = -1
    let rollSign = 1
    let senderLoop = false
    let receiverLoop = false
    let handlerInstalled = false

    function tiltToSpeed(angle: number): number {
        if (Math.abs(angle) <= deadZone) return 0
        let speed = Math.min(maxSpeed, (Math.abs(angle) - deadZone) * maxSpeed / (maxTilt - deadZone))
        return Math.round(angle < 0 ? -speed : speed)
    }

    function sendDrive(left: number, right: number): void {
        radio.sendValue("drive", (left + 100) * 1000 + right + 100)
    }

    /** Initialize the handheld controller. Starts with transmission disabled. */
    //% block="initialize tilt controller | radio group %group" group.defl=10 group.min=0 group.max=255 weight=100 group="Radio"
    export function init(group: number): void {
        if (mode == 1) stop()
        if (mode == 2) {
            received = false
            HTX_bil.stopBothMotors()
        }
        mode = 1
        applyRadioGroup(group)
        led.enable(true)
        basic.clearScreen()
        if (!senderLoop) {
            senderLoop = true
            control.inBackground(function () {
                while (true) {
                    if (mode == 1 && active) {
                        if (pendingNeutralPackets > 0) {
                            pendingNeutralPackets--
                            sendDrive(0, 0)
                        } else {
                            let forward = tiltToSpeed(pitchSign * getPitch())
                            let steering = tiltToSpeed(rollSign * getRoll())
                            let left = forward + steering
                            let right = forward - steering
                            let peak = Math.max(Math.abs(left), Math.abs(right))
                            if (peak > maxSpeed && peak > 0) {
                                left = Math.round(left * maxSpeed / peak)
                                right = Math.round(right * maxSpeed / peak)
                            }
                            sendDrive(left, right)
                        }
                    }
                    basic.pause(interval)
                }
            })
        }
    }

    /** Enable movement when the controller is within the neutral zone. */
    //% block="start tilt control" weight=90 group="Radio"
    export function start(): void {
        if (mode != 1 || active) return
        if (Math.abs(getPitch()) > deadZone || Math.abs(getRoll()) > deadZone) return
        // Give the receiver three opportunities to receive neutral before movement.
        sendDrive(0, 0)
        pendingNeutralPackets = 2
        active = true
        led.plot(2, 2)
    }

    /** Send a final neutral command and stop transmitting. */
    //% block="stop tilt control" weight=89 group="Radio"
    export function stop(): void {
        if (mode != 1 || !active) return
        active = false
        pendingNeutralPackets = 0
        sendDrive(0, 0)
        basic.clearScreen()
    }

    /** Call from an on-button-A event to switch transmission on or off. */
    //% block="toggle radio" weight=98 group="Radio"
    export function toggleRadio(): void {
        if (active) stop()
        else start()
    }

    //% block="radio is active" weight=97 group="Radio"
    export function isActive(): boolean {
        return mode == 1 && active
    }

    function applyRadioGroup(group: number): void {
        radioGroup = Math.constrain(Math.round(group), 0, 255)
        radio.setGroup(radioGroup)
    }

    /** A group change stops movement and requires reactivation on the sender. */
    //% block="set radio group to %group" group.defl=10 group.min=0 group.max=255 weight=96 group="Radio"
    export function setRadioGroup(group: number): void {
        group = Math.constrain(Math.round(group), 0, 255)
        if (group == radioGroup) return
        if (mode == 1) stop()
        if (mode == 2) {
            received = false
            HTX_bil.stopBothMotors()
        }
        applyRadioGroup(group)
    }

    /** Read pitch in degrees. */
    //% block="get pitch" weight=90 group="Sensors"
    export function getPitch(): number {
        return input.rotation(Rotation.Pitch)
    }

    /** Read roll in degrees. */
    //% block="get roll" weight=89 group="Sensors"
    export function getRoll(): number {
        return input.rotation(Rotation.Roll)
    }

    /** Read total acceleration in milli-g, including gravity. */
    //% block="acceleration strength" weight=88 group="Sensors"
    export function getAcceleration(): number {
        return input.acceleration(Dimension.Strength)
    }

    /** Run code when the micro:bit detects a shake gesture. */
    //% block="on controller shake" weight=87 group="Sensors"
    export function onShake(handler: () => void): void {
        input.onGesture(Gesture.Shake, handler)
    }

    //% block="set maximum speed to %speed percent" speed.min=0 speed.max=100 speed.defl=60 weight=80 group="Tilt control"
    export function setMaxSpeed(speed: number): void {
        maxSpeed = Math.constrain(Math.round(speed), 0, 100)
    }
    //% block="set neutral zone to %degrees degrees" degrees.min=0 degrees.max=25 degrees.defl=10 weight=79 group="Tilt control"
    export function setDeadZone(degrees: number): void {
        deadZone = Math.constrain(Math.round(degrees), 0, maxTilt - 1)
    }
    //% block="set maximum tilt to %degrees degrees" degrees.min=15 degrees.max=80 degrees.defl=35 weight=78 group="Tilt control"
    export function setMaxTilt(degrees: number): void {
        maxTilt = Math.constrain(Math.round(degrees), deadZone + 1, 80)
    }
    //% block="set radio update interval to %ms ms" ms.min=20 ms.max=100 ms.defl=50 weight=77 group="Tilt control"
    export function setUpdateInterval(ms: number): void {
        interval = Math.constrain(Math.round(ms), 20, 100)
    }
    //% block="reverse tilt axes | pitch %pitch | roll %roll" weight=76 group="Tilt control"
    export function reverseTilt(pitch: boolean, roll: boolean): void {
        pitchSign = pitch ? 1 : -1
        rollSign = roll ? -1 : 1
    }

    function driveMotors(left: number, right: number): void {
        // Receiver speed cap is independent of the sender cap.
        left = Math.constrain(left, -maxSpeed, maxSpeed)
        right = Math.constrain(right, -maxSpeed, maxSpeed)
        let a = Math.round(Math.abs(left) * 1023 / 100)
        let b = Math.round(Math.abs(right) * 1023 / 100)
        if (left > 0) HTX_bil.motorAForward(a)
        else if (left < 0) HTX_bil.motorABackward(a)
        else HTX_bil.stopMotorA()
        if (right > 0) HTX_bil.motorBForward(b)
        else if (right < 0) HTX_bil.motorBBackward(b)
        else HTX_bil.stopMotorB()
    }

    /** Initialize the robot receiver and its HTX_bil motor drivers. */
    //% block="initialize robot receiver | radio group %group" group.defl=10 group.min=0 group.max=255 weight=95 group="Receiver"
    export function initReceiver(group: number): void {
        if (mode == 1) stop()
        mode = 2
        received = false
        HTX_bil.init()
        HTX_bil.stopBothMotors()
        applyRadioGroup(group)
        if (!handlerInstalled) {
            handlerInstalled = true
            radio.onReceivedValue(function (name, value) {
                if (mode != 2 || name != "drive" || value < 0 || value != Math.floor(value)) return
                let left = Math.idiv(value, 1000) - 100
                let right = value % 1000 - 100
                if (Math.abs(left) > 100 || Math.abs(right) > 100) return
                // Require a neutral packet after startup or lost connection.
                if (!received && (left != 0 || right != 0)) return
                lastSignal = input.runningTime()
                received = true
                driveMotors(left, right)
            })
        }
        if (!receiverLoop) {
            receiverLoop = true
            control.inBackground(function () {
                while (true) {
                    if (mode == 2 && received && input.runningTime() - lastSignal >= timeout) {
                        received = false
                        HTX_bil.stopBothMotors()
                    }
                    basic.pause(20)
                }
            })
        }
    }
    //% block="set receiver timeout to %ms ms" ms.min=150 ms.max=1000 ms.defl=300 weight=75 group="Receiver"
    export function setReceiverTimeout(ms: number): void {
        timeout = Math.constrain(Math.round(ms), 150, 1000)
    }
}
