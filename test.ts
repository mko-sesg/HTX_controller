// Sender test for the MakeCode extension project. The robot uses a separate project.
HTX_controller.init(10)

input.onButtonPressed(Button.A, function () {
    HTX_controller.toggleRadio()
})

input.onButtonPressed(Button.B, function () {
    serial.writeValue("pitch", HTX_controller.getPitch())
    serial.writeValue("roll", HTX_controller.getRoll())
    serial.writeValue("acceleration", HTX_controller.getAcceleration())
    serial.writeValue("active", HTX_controller.isActive() ? 1 : 0)
})

input.onButtonPressed(Button.AB, function () {
    HTX_controller.setRadioGroup(11)
})

HTX_controller.onShake(function () {
    HTX_controller.stop()
    serial.writeValue("shake", 1)
})
