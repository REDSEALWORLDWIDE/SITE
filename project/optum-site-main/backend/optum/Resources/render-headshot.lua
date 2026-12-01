-- A player's head, close up: the site's player icons and the Xbox app's (Services/Avatars.cs).
-- {{...}} are filled in by the backend. Returns the PNG as base64 (ThumbnailGenerator:Click).
local baseUrl = "{{BaseUrl}}"
pcall(function() game:GetService("ContentProvider"):SetBaseUrl(baseUrl .. "/") end)
game:GetService("ScriptContext").ScriptsDisabled = true

local Player = game.Players:CreateLocalPlayer({{UserId}})
Player.CharacterAppearance = baseUrl .. "/Asset/CharacterFetch.ashx?userId={{UserId}}"
Player:LoadCharacter(false)
local Character = Player.Character

local colors = {
	["Head"] = {{HeadColor}}, ["Torso"] = {{TorsoColor}},
	["Left Arm"] = {{LeftArmColor}}, ["Right Arm"] = {{RightArmColor}},
	["Left Leg"] = {{LeftLegColor}}, ["Right Leg"] = {{RightLegColor}},
}
for name, id in pairs(colors) do
	local limb = Character:FindFirstChild(name)
	if limb then limb.BrickColor = BrickColor.new(id) end
end

-- A camera on the face, a little from the side, as gametest1's headshots.
local Head = Character:FindFirstChild("Head")
local Camera = Instance.new("Camera", Character)
Camera.Name = "ThumbnailCamera"
Camera.CameraType = Enum.CameraType.Scriptable
Camera.CoordinateFrame = CFrame.new(Head.Position + CFrame.Angles(0, -0.2, 0).lookVector.unit * 3, Head.Position)
Camera.FieldOfView = 30
workspace.CurrentCamera = Camera

return game:GetService("ThumbnailGenerator"):Click("PNG", {{X}}, {{Y}}, true)
