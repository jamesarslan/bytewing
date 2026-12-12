;; Bytewing's arcade flight model. Metres, seconds, radians. The host owns the
;; terrain and contact flag. These eight values are the entire simulation state.
(module
  (import "math" "sin" (func $sin (param f64) (result f64)))
  (import "math" "cos" (func $cos (param f64) (result f64)))

  (global $x     (export "x")     (mut f64) (f64.const 0))
  (global $y     (export "y")     (mut f64) (f64.const 0))
  (global $z     (export "z")     (mut f64) (f64.const 0))
  (global $yaw   (export "yaw")   (mut f64) (f64.const 0))
  (global $pitch (export "pitch") (mut f64) (f64.const 0))
  (global $bank  (export "bank")  (mut f64) (f64.const 0))
  (global $speed (export "speed") (mut f64) (f64.const 0))
  (global $vy    (export "vy")    (mut f64) (f64.const 0))

  (func $limit (param $v f64) (param $max f64) (result f64)
    (f64.max (f64.neg (local.get $max)) (f64.min (local.get $v) (local.get $max))))

  ;; A rate-limited response to a target, without extra integrator state.
  (func $follow (param $v f64) (param $goal f64) (param $rate f64) (param $dt f64) (result f64)
    (f64.add (local.get $v)
      (f64.mul (local.get $dt)
        (call $limit
          (f64.mul (f64.const 3.8) (f64.sub (local.get $goal) (local.get $v)))
          (local.get $rate)))))

  (func (export "step") (param $dt f64) (param $right f64) (param $up f64)
        (param $throttle f64) (param $ground f64) (param $brake f64)
    (local $v f64) (local $v2 f64) (local $a f64) (local $turn f64)
    (local $vertical f64) (local $loss f64) (local $stall f64) (local $travel f64)

    ;; Quadratic parasitic drag and curved throttle. In trimmed level flight,
    ;; thrust balances drag at 60 m/s on 70% power and 86 m/s on full power.
    (local.set $v (global.get $speed))
    (local.set $v2 (f64.mul (local.get $v) (local.get $v)))
    (local.set $a
      (f64.sub
        (f64.mul (local.get $throttle)
          (f64.add (f64.const 2.3) (f64.mul (f64.const 7.7) (local.get $throttle))))
        (f64.add (f64.const 1) (f64.mul (f64.const 0.001217) (local.get $v2)))))

    (if (f64.gt (local.get $ground) (f64.const 0)) (then
      ;; Rolling resistance, wheel brakes and steering. No pivoting in place.
      (local.set $a (f64.sub (local.get $a)
        (f64.add (f64.const 1.3) (f64.mul (f64.const 15) (local.get $brake)))))
      (local.set $turn (f64.div
        (f64.mul (f64.mul (local.get $right) (local.get $v)) (f64.const 0.04))
        (f64.add (f64.const 1) (f64.mul (local.get $v2) (f64.const 0.00390625)))))
      (global.set $bank (call $follow (global.get $bank) (f64.const 0) (f64.const 2) (local.get $dt)))
      (global.set $pitch (call $follow (global.get $pitch)
        (f64.mul (f64.max (f64.const 0) (local.get $up))
          (f64.max (f64.const 0) (f64.min (f64.const 0.2)
            (f64.mul (f64.const 0.02) (f64.sub (local.get $v) (f64.const 21))))))
        (f64.const 0.75) (local.get $dt)))
      (global.set $vy (f64.const 0))
      ;; Only a deliberate rotation lifts the wheels off the runway.
      (if (i32.and
            (i32.and (f64.ge (local.get $v) (f64.const 34)) (f64.gt (local.get $up) (f64.const 0)))
            (i32.and (f64.gt (global.get $pitch) (f64.const 0.04)) (f64.lt (local.get $brake) (f64.const 0.1))))
        (then (global.set $vy (f64.mul (local.get $v) (call $sin (global.get $pitch))))))
    ) (else
      (global.set $bank (call $follow (global.get $bank)
        (f64.mul (f64.const 1.16) (local.get $right)) (f64.const 1.95) (local.get $dt)))
      ;; Available vertical lift scales with v² cos(bank). Trim takes up the
      ;; slack until the wing reaches its limit, 25 m/s when wings are level.
      (local.set $vertical (call $cos (global.get $bank)))
      (local.set $loss (f64.sub (f64.const 1) (local.get $vertical)))
      (local.set $stall (f64.max (f64.const 0) (f64.sub (f64.const 1)
        (f64.mul (f64.const 0.0016) (f64.mul (local.get $v2) (local.get $vertical))))))
      (global.set $pitch (call $follow (global.get $pitch)
        (f64.sub
          (f64.mul (f64.mul (local.get $up) (f64.const 0.61))
            (f64.sub (f64.const 1) (local.get $stall)))
          (f64.mul (f64.const 0.5) (local.get $stall)))
        (f64.const 0.95) (local.get $dt)))

      ;; Coordinated turn: g tan(bank) / v, reduced as the wing loses lift.
      (local.set $turn (f64.mul (f64.sub (f64.const 1) (local.get $stall))
        (call $limit (f64.div
          (f64.mul (f64.const 9.81) (call $sin (global.get $bank)))
          (f64.max (f64.const 1) (f64.mul (local.get $vertical) (local.get $v))))
          (f64.const 0.47))))

      ;; Exchange speed for height along the actual flight path. Extra induced
      ;; drag in turns and stalls, plus a speed brake independent of wheel drag.
      (local.set $a (f64.sub (local.get $a)
        (f64.add
          (f64.mul (f64.const 9.81)
            (call $limit (f64.div (global.get $vy) (f64.max (f64.const 1) (local.get $v))) (f64.const 1)))
          (f64.add (f64.mul (f64.const 1.4) (local.get $loss))
            (f64.add (f64.mul (f64.const 4) (local.get $stall))
              (f64.mul (f64.const 0.002) (f64.mul (local.get $brake) (local.get $v2))))))))

      ;; Attitude changes before the velocity vector does. A steep turn costs
      ;; some height, a stall progressively drops the nose and increases sink.
      (global.set $vy (call $follow (global.get $vy)
        (f64.sub
          (f64.mul (f64.mul (local.get $v) (call $sin (global.get $pitch)))
            (f64.sub (f64.const 1) (local.get $stall)))
          (f64.add (f64.mul (f64.const 3) (f64.mul (local.get $loss) (local.get $loss)))
            (f64.mul (f64.const 16) (local.get $stall))))
        (f64.sub (f64.const 32) (f64.mul (f64.const 22.19) (local.get $stall)))
        (local.get $dt)))
    ))

    ;; Project true airspeed onto the horizontal plane. The vertical component
    ;; sets a lower bound, including during recovery from zero-speed free fall.
    (local.set $v
      (f64.max (f64.abs (global.get $vy)) (f64.min (f64.const 110)
        (f64.add (local.get $v) (f64.mul (local.get $a) (local.get $dt))))))
    (global.set $speed (local.get $v))
    (global.set $yaw (f64.add (global.get $yaw) (f64.mul (local.get $turn) (local.get $dt))))
    (local.set $travel (f64.mul (local.get $dt) (f64.sqrt
      (f64.sub (f64.mul (local.get $v) (local.get $v)) (f64.mul (global.get $vy) (global.get $vy))))))
    (global.set $x (f64.add (global.get $x) (f64.mul (local.get $travel) (call $sin (global.get $yaw)))))
    (global.set $y (f64.add (global.get $y) (f64.mul (local.get $dt) (global.get $vy))))
    (global.set $z (f64.add (global.get $z) (f64.mul (local.get $travel) (call $cos (global.get $yaw))))))
)
