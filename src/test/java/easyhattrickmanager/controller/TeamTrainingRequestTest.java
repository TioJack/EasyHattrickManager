package easyhattrickmanager.controller;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import easyhattrickmanager.repository.UpdateExecutionDAO;
import easyhattrickmanager.service.JwtService;
import jakarta.servlet.Filter;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:mysql://127.0.0.1:1/ehm_test",
    "spring.datasource.username=test",
    "spring.datasource.password=test",
    "spring.mail.host=localhost",
    "spring.mail.test-connection=false",
    "ehm.oauth-consumer-key=test",
    "ehm.oauth-consumer-secret=test",
    "ehm.register-callback-url=http://localhost/callback",
    "ehm.cron-add-active-update-executions=-",
    "ehm.cron-check-data=-",
    "ehm.cron-check-active=-",
    "libre-translate-feign-client.name=libretranslate-test",
    "libre-translate-feign-client.url=http://127.0.0.1:1"
})
class TeamTrainingRequestTest {

    @MockitoBean(enforceOverride = true)
    private UpdateExecutionDAO updateExecutionDAO;

    @Autowired
    private WebApplicationContext context;

    @Autowired
    @Qualifier("springSecurityFilterChain")
    private Filter securityFilter;

    @Autowired
    private JwtService jwtService;

    @Test
    void acceptsExperienceSublevelInTrainingAndProgressRequests() throws Exception {
        MockMvc mvc = MockMvcBuilders.webAppContextSetup(context).addFilters(securityFilter).build();
        String authorization = "Bearer " + jwtService.generateToken("training-test");
        String request = """
            {
              "iniWeek": {"season":84,"week":1,"date":"2026-11-13T00:00:00+01:00"},
              "players": [{
                "player": {
                  "id":488172024,"age":23,"ageDays":72,"salary":330700,
                  "playerForm":6,"experience":4,"playerExpInfo":{"exp":4.742016666666668},
                  "staminaSkill":7,"keeperSkill":1,"defenderSkill":6,"playmakerSkill":14,
                  "wingerSkill":17,"passingSkill":5,"scorerSkill":5,"setPiecesSkill":2
                },
                "inclusionWeek":1,"departureWeek":null
              }],
              "stages": [{"id":1,"duration":16,"coach":5,"assistants":10,
                "intensity":100,"stamina":10,"training":"DEFENDING"}],
              "participations": [{"stageId":1,"playerId":488172024,"participation":100}],
              "calculateBestFormation":false
            }
            """;

        mvc.perform(post("/data/teamTraining/progress").header(HttpHeaders.AUTHORIZATION, authorization)
                .contentType(MediaType.APPLICATION_JSON).content(request))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.totalWeeks").value(16))
            .andExpect(jsonPath("$.done").value(false));
        mvc.perform(post("/data/teamTraining").header(HttpHeaders.AUTHORIZATION, authorization)
                .contentType(MediaType.APPLICATION_JSON).content(request))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.weekPlayers.16[0].experience").value(4))
            .andExpect(jsonPath("$.weekPlayers.16[0].playerExpInfo.exp").value(4.742016666666668));
        mvc.perform(post("/data/teamTraining/progress").header(HttpHeaders.AUTHORIZATION, authorization)
                .contentType(MediaType.APPLICATION_JSON).content(request))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.calculatedWeeks").value(16))
            .andExpect(jsonPath("$.done").value(true));
    }
}
