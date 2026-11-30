var Vec3 = require("../src/math/Vec3");
var Box = require('../src/shapes/Box');
var Body = require('../src/objects/Body');
var Plane = require('../src/shapes/Plane');
var World = require('../src/world/World');
var NaiveBroadphase = require('../src/collision/NaiveBroadphase');

module.exports = {

    removeUnrelatedBody_survivingContactPersists: function(test){
        var world = new World();
        world.gravity.set(0, 0, -9.82);
        world.broadphase = new NaiveBroadphase();

        // Body A - static ground
        var groundShape = new Plane();
        var groundBody = new Body({ mass: 0 });
        groundBody.addShape(groundShape);
        groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
        world.addBody(groundBody);

        // Body B - decorative, no contact with A or C
        var bodyB = new Body({ mass: 1 });
        bodyB.addShape(new Box(new Vec3(0.5, 0.5, 0.5)));
        bodyB.position.set(5, 0, 5);
        world.addBody(bodyB);

        // Body C - dynamic box resting on ground (A)
        var bodyC = new Body({ mass: 1 });
        bodyC.addShape(new Box(new Vec3(0.5, 0.5, 0.5)));
        bodyC.position.set(0, 0, 0.5);
        world.addBody(bodyC);

        // Step once to establish contact between A (ground) and C (box)
        world.step(1 / 60);

        // Verify A and C are in contact
        var acInContact = false;
        for (var i = 0; i < world.contacts.length; i++) {
            var c = world.contacts[i];
            if ((c.bi === groundBody && c.bj === bodyC) ||
                (c.bi === bodyC && c.bj === groundBody)) {
                acInContact = true;
                break;
            }
        }
        test.ok(acInContact, 'A and C should be in contact after first step');

        // Record positions before removal
        var groundPosBefore = groundBody.position.clone();
        var bodyCPosBefore = bodyC.position.clone();

        // Record contact count and pairs before removal
        var contactCountBefore = world.contacts.length;
        var pairKeysBefore = [];
        for (var i = 0; i < world.contacts.length; i++) {
            var c = world.contacts[i];
            pairKeysBefore.push(c.bi.id + '-' + c.bj.id);
        }

        // Remove body B (decorative, no contact)
        world.removeBody(bodyB);

        // Step two more frames
        world.step(1 / 60);
        world.step(1 / 60);

        // Verify body B is no longer in the world
        test.equal(world.bodies.indexOf(bodyB), -1, 'B should be removed from world');
        test.equal(bodyB.world, null, 'B.world should be null');

        // Verify A and C are still in contact after removal + step
        var acInContactAfter = false;
        for (var i = 0; i < world.contacts.length; i++) {
            var c = world.contacts[i];
            if ((c.bi === groundBody && c.bj === bodyC) ||
                (c.bi === bodyC && c.bj === groundBody)) {
                acInContactAfter = true;
                break;
            }
        }
        test.ok(acInContactAfter, 'A and C should still be in contact after removing B and stepping');

        // Record positions after steps
        var groundPosAfter = groundBody.position.clone();
        var bodyCPosAfter = bodyC.position.clone();

        // Record contact pairs after
        var pairKeysAfter = [];
        for (var i = 0; i < world.contacts.length; i++) {
            var c = world.contacts[i];
            pairKeysAfter.push(c.bi.id + '-' + c.bj.id);
        }

        // Verify C hasn't fallen through the ground (z should be around 0.5)
        test.ok(bodyCPosAfter.z >= 0.4, 'Body C should not fall through ground. z=' + bodyCPosAfter.z);
        test.ok(bodyCPosAfter.z <= 1.0, 'Body C should remain near ground. z=' + bodyCPosAfter.z);

        // Verify ground hasn't moved
        test.ok(Math.abs(groundPosAfter.x - groundPosBefore.x) < 0.001, 'Ground should not move x');
        test.ok(Math.abs(groundPosAfter.y - groundPosBefore.y) < 0.001, 'Ground should not move y');
        test.ok(Math.abs(groundPosAfter.z - groundPosBefore.z) < 0.001, 'Ground should not move z');

        // Verify no contacts involve body B
        for (var i = 0; i < world.contacts.length; i++) {
            var c = world.contacts[i];
            test.ok(c.bi !== bodyB && c.bj !== bodyB, 'No contact should involve removed body B');
        }

        // Save artifacts
        var fs = require('fs');
        var path = require('path');
        var outDir = path.join(__dirname, '..', 'artifacts');
        var data = {
            groundPosBefore: { x: groundPosBefore.x, y: groundPosBefore.y, z: groundPosBefore.z },
            bodyCPosBefore: { x: bodyCPosBefore.x, y: bodyCPosBefore.y, z: bodyCPosBefore.z },
            groundPosAfter: { x: groundPosAfter.x, y: groundPosAfter.y, z: groundPosAfter.z },
            bodyCPosAfter: { x: bodyCPosAfter.x, y: bodyCPosAfter.y, z: bodyCPosAfter.z },
            pairKeysBefore: pairKeysBefore,
            pairKeysAfter: pairKeysAfter,
            contactCountBefore: contactCountBefore,
            contactCountAfter: world.contacts.length,
            acInContactBefore: acInContact,
            acInContactAfter: acInContactAfter
        };
        fs.writeFileSync(path.join(outDir, 'remove_body_positions.json'), JSON.stringify(data, null, 2));

        test.done();
    }
};
